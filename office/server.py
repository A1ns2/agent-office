"""Serves the game and passes tasks to the agents.

Five agents and the engine come from https://github.com/A1ns2/ai-agents. That project does the real work:
the agents, their tools and the check of their proof. The other agents are in the folder crew.
This file only gives the game a small API to talk to them.
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, os.environ.get("AI_AGENTS", str(Path(__file__).parent.parent.parent / "ai-agents")))

import httpx
from agents.library import AGENTS as LIBRARY
from agents.model import OLLAMA_MODEL, OLLAMA_URL, chat
from agents.runs import Run, Runs
from agents.web import EXAMPLES, HOSTS, MAX_QUESTION, MAX_SIZE, read_uploads
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from office.brain import lively, patient
from office.crew import CREW
from office.meeting import BY_SLUG, MAX_ANSWER, MAX_IDEA, Meetings
from office.memory import Notebook, when
from office.radio import NoRadio, Radio

HERE = Path(__file__).parent
STATIC = HERE / "static"
AGENTS = LIBRARY | CREW


def folder_of(slug: str) -> Path:
    return (HERE / "examples" if slug in CREW else EXAMPLES) / slug


def examples_of(slug: str) -> list[str]:
    folder = folder_of(slug)
    return sorted(p.name for p in folder.iterdir()) if folder.is_dir() else []


def read_example(slug: str, name: str) -> dict[str, str]:
    """An example is a file, or a folder with files that belong together."""
    path = folder_of(slug) / name
    files = sorted(path.iterdir()) if path.is_dir() else [path]
    return {file.name: file.read_text("utf-8") for file in files}


class Desks(Runs):
    """Every agent in the office can have one task waiting. The model still works on one at a time. What is done goes into the notebook."""

    def __init__(self, chat, notebook: Notebook):
        super().__init__(chat)
        self._notebook = notebook

    def _work(self, item: Run, documents: dict[str, str]) -> None:
        super()._work(item, documents)
        if item.events and item.events[-1]["type"] == "result":
            self._notebook.add_task(item.agent.slug, item.question or item.agent.task, documents, item.events[-1])

    def busy(self) -> bool:
        with self._lock:
            return sum(not run.finished for run in self._runs.values()) >= len(AGENTS)


app = FastAPI(title="Agent Office", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=HOSTS)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


def open_office(talk, speak=None, notebook: Notebook | None = None) -> None:
    """talk is the AI model for the tasks, speak for the conversations. They are the same model, so they share it, one at a time."""
    app.state.notebook = notebook or Notebook()
    app.state.desks = Desks(talk, app.state.notebook)
    app.state.meetings = Meetings(speak or talk, app.state.desks._model, app.state.notebook, AGENTS)


NOTES = Path(os.environ["OFFICE_NOTES"]) if os.environ.get("OFFICE_NOTES") else None
open_office(patient(chat), patient(lively), Notebook(NOTES))


@app.middleware("http")
async def protect(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method == "POST" and origin != f"{request.url.scheme}://{request.headers.get('host')}":
        return JSONResponse({"problem": "Tasks can only come from the game."}, status_code=403)  # another website tried it
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = "default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
def game():
    return FileResponse(STATIC / "index.html")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/busy")
def busy():
    """Is somebody thinking? Then the game leaves the graphics card to the model."""
    return {"busy": app.state.desks._model.locked()}


@app.get("/api/staff")
def staff():
    fields = ("slug", "name", "job", "give", "get", "task", "task_label", "files", "result_word")
    return [{name: getattr(agent, name) for name in fields} | {"examples": examples_of(agent.slug)} for agent in AGENTS.values()]


@app.get("/api/model")
def model():
    """Can the agents work right now?"""
    try:
        names = [item["name"] for item in httpx.get(f"{OLLAMA_URL}/api/tags", timeout=3).json()["models"]]
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return {"ready": False, "problem": "The agents cannot reach their AI model. Start Ollama on this computer."}
    if not any(name == OLLAMA_MODEL or name.split(":")[0] == OLLAMA_MODEL for name in names):
        return {"ready": False, "problem": f"The AI model is not installed. Run: ollama pull {OLLAMA_MODEL}"}
    return {"ready": True, "problem": ""}


@app.post("/api/tasks")
async def give_task(slug: str = Form(), question: str = Form(""), text: str = Form(""), example: str = Form(""), files: list[UploadFile] = File([])):
    if slug not in AGENTS:
        raise HTTPException(404)
    agent, question, documents = AGENTS[slug], question.strip(), {}
    try:
        if len(question) > MAX_QUESTION:
            raise ValueError(f"Keep the question under {MAX_QUESTION} characters.")
        if not agent.files:
            if not question:
                raise ValueError("Type a question first.")
        elif example:
            if example not in examples_of(slug):
                raise ValueError("That document does not exist.")
            documents = read_example(slug, example)
        else:
            documents = await read_uploads(files)
            if len(text) > MAX_SIZE:
                raise ValueError("The text is too long.")
            if text.strip():
                documents["pasted text"] = text.replace("\r\n", "\n")
            if not any(content.strip() for content in documents.values()):
                raise ValueError("Paste a text or choose a file first.")
        if app.state.desks.busy():
            raise ValueError("Everyone is busy. Wait until somebody is done.")
    except ValueError as problem:
        return JSONResponse({"problem": str(problem)}, status_code=400)
    return {"id": app.state.desks.start(agent, documents, question).id}


@app.get("/api/tasks/{task_id}")
def task(task_id: str, after: int = 0):
    run = app.state.desks.get(task_id)
    if not run:
        raise HTTPException(404)
    finished = run.finished  # read this first, so no last event is missed
    return {"events": run.events[max(0, after):], "finished": finished}


@app.post("/api/meetings")
def call_meeting(idea: str = Form(""), who: str = Form(""), place: str = Form("meeting")):
    """who: names such as code,data. Without it everybody comes. Without an idea they just come, and wait for what you say."""
    idea, people = idea.strip(), [slug for slug in BY_SLUG if slug in who.split(",")] if who else list(BY_SLUG)
    if place not in ("meeting", "office", "phone") or not people:
        return JSONResponse({"problem": "Choose who should come."}, status_code=400)
    if len(idea) > MAX_IDEA:
        return JSONResponse({"problem": f"Keep it under {MAX_IDEA} characters."}, status_code=400)
    if app.state.meetings.busy():
        return JSONResponse({"problem": "They are still talking in the other meeting."}, status_code=400)
    return {"id": app.state.meetings.start(idea, people, place).id, "people": people}


def find_meeting(meeting_id: str):
    meeting = app.state.meetings.get(meeting_id)
    if not meeting:
        raise HTTPException(404)
    return meeting


@app.get("/api/meetings/{meeting_id}")
def listen(meeting_id: str, after: int = 0):
    meeting = find_meeting(meeting_id)
    working = meeting.working  # read this first, so no last event is missed
    return {"events": meeting.events[max(0, after):], "working": working, "ended": meeting.ended}


@app.post("/api/meetings/{meeting_id}/answer")
def answer(meeting_id: str, text: str = Form(""), to: str = Form("")):
    meeting, text = find_meeting(meeting_id), text.strip()
    if not text or len(text) > MAX_ANSWER:
        return JSONResponse({"problem": f"Say something first, in at most {MAX_ANSWER} characters."}, status_code=400)
    if meeting.working or meeting.ended:
        return JSONResponse({"problem": "The meeting is over." if meeting.ended else "Let them finish first."}, status_code=400)
    meeting.answer(text, to if to in BY_SLUG else "")
    return {"ok": True}


@app.post("/api/meetings/{meeting_id}/close")
def close_meeting(meeting_id: str, minutes: str = Form("yes")):
    meeting = find_meeting(meeting_id)
    if meeting.working or meeting.ended:
        return JSONResponse({"problem": "The meeting is over." if meeting.ended else "Let them finish first."}, status_code=400)
    meeting.close(minutes == "yes")
    return {"ok": True}


@app.get("/api/desk/{slug}")
def desk_talk(slug: str):
    """The talk with one agent at the desk. After this it works like a meeting with one person."""
    if slug not in AGENTS:
        raise HTTPException(404)
    talk = app.state.meetings.at_desk(slug)
    return {"id": talk.id}


@app.get("/api/memory")
def memory():
    """What the office remembers. The game shows it, so nothing is kept in secret."""
    book = app.state.notebook
    return {"facts": book.facts, "saved": NOTES is not None, "notes": [{"id": n["id"], "kind": n["kind"], "who": n["who"], "when": when(n["when"]), "title": ", ".join(n.get("files") or []) or n["question"][:120], "text": n["conclusion"]} for n in reversed(book.notes)]}


@app.post("/api/memory/forget")
def forget(note: int = Form(0), fact: str = Form(""), everything: str = Form("")):
    app.state.notebook.forget(note, fact, everything == "yes")
    if everything == "yes":
        app.state.meetings.forget()
    return memory()


radio = Radio()


@app.get("/api/radio")
def tune():
    """A random episode of a music podcast."""
    try:
        return radio.random()
    except NoRadio as problem:
        return JSONResponse({"problem": str(problem)}, status_code=503)


@app.get("/api/radio/{key}")
async def play(key: str, request: Request):
    try:
        status, headers, sound = await radio.open(key, request.headers.get("range", ""))
    except NoRadio as problem:
        return JSONResponse({"problem": str(problem)}, status_code=404)
    return StreamingResponse(sound, status_code=status, headers=headers)
