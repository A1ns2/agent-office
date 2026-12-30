"""The meeting, with a stand-in for the model."""

import json
import random
import threading
import time
from datetime import datetime

import pytest
from fake_office import chat
from agents.engine import ModelProblem
from agents.tools import ToolError
from fastapi.testclient import TestClient

from office import server
from office.brain import patient
from office.meeting import REACTIONS, TEAM, Meeting, calculate, tidy, wants_amount
from office.memory import Notebook, when

HOME = "http://localhost:8200"
IDEA = "An app where students swap their old textbooks at school."


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("THINKING", "0")
    server.open_office(chat)
    return TestClient(server.app, base_url=HOME, headers={"Origin": HOME})


def rest(client, meeting):
    for _ in range(300):
        data = client.get(f"/api/meetings/{meeting}").json()
        if not data["working"]:
            return data["events"]
        time.sleep(0.02)
    raise AssertionError("they keep talking")


def speakers(events):
    return [e["who"] for e in events if e["type"] == "said"]


def test_a_complete_meeting(client):
    meeting = client.post("/api/meetings", data={"idea": IDEA}).json()["id"]
    said = speakers(rest(client, meeting))
    assert said[:9] == [one.slug for one in TEAM]  # everybody gets a turn
    assert 1 <= len(said) - 9 <= 4
    assert client.post(f"/api/meetings/{meeting}/answer", data={"text": "Viktor, who may join?"}).status_code == 200
    assert speakers(rest(client, meeting))[len(said):] == ["contract"]
    client.post(f"/api/meetings/{meeting}/answer", data={"text": "What does it cost?"})
    assert speakers(rest(client, meeting))[-2:] == ["code", "data"]
    client.post(f"/api/meetings/{meeting}/close")
    last = rest(client, meeting)[-1]
    assert last["type"] == "minutes" and last["ideas"] == [{"who": "code", "text": "Start small."}]
    assert "over" in client.post(f"/api/meetings/{meeting}/answer", data={"text": "One more thing"}).json()["problem"]
    note = client.get("/api/memory").json()["notes"][0]
    assert note["kind"] == "meeting" and note["text"] == "The team likes it." and "today" in note["when"]


def test_a_greeting_is_no_project(client):
    meeting = client.post("/api/meetings", data={"idea": "hello to all of you, my name is Sam"}).json()["id"]
    said = speakers(rest(client, meeting))
    assert sorted(said) == sorted(one.slug for one in TEAM)  # one line each, and no reactions
    assert client.get("/api/memory").json()["facts"] == ["The boss is called Sam."]


def test_only_who_you_call(client):
    answer = client.post("/api/meetings", data={"idea": "", "who": "data,jobs", "place": "office"}).json()
    assert answer["people"] == ["data", "jobs"] and rest(client, answer["id"]) == []  # they wait for what you say
    client.post(f"/api/meetings/{answer['id']}/answer", data={"text": "hello all"})
    assert set(speakers(rest(client, answer["id"]))) == {"data", "jobs"}
    client.post(f"/api/meetings/{answer['id']}/close", data={"minutes": "no"})
    assert rest(client, answer["id"])[-1]["type"] == "said"
    assert client.get("/api/memory").json()["notes"][0]["who"] == ["data", "jobs"]
    assert client.post("/api/meetings", data={"idea": IDEA, "who": "nobody"}).status_code == 400


def give(client, **task):
    number = client.post("/api/tasks", data=task).json()["id"]
    for _ in range(300):
        if client.get(f"/api/tasks/{number}").json()["finished"] and client.get("/api/memory").json()["notes"]:
            return
        time.sleep(0.02)
    raise AssertionError("not finished")


def test_they_remember_a_task(client):
    give(client, slug="contract", example="gym-trial.txt")
    desk = client.get("/api/desk/contract").json()["id"]
    client.post(f"/api/meetings/{desk}/answer", data={"text": "How much is the registration fee in this contract?"})
    events = rest(client, desk)
    assert [e["type"] for e in events] == ["you", "thinking", "step", "said"] and events[2]["worked"]  # looked in the contract again
    meeting = client.post("/api/meetings", data={"idea": "Let us talk about the earlier contract of the gym"}).json()["id"]
    assert speakers(rest(client, meeting))[0] == "contract"  # who did it speaks first
    # The desk talk goes on, and a forgotten note is really gone
    assert client.get("/api/desk/contract").json()["id"] == desk
    note = client.get("/api/memory").json()["notes"][0]["id"]
    assert client.post("/api/memory/forget", data={"note": note}).json()["notes"] == []
    client.post("/api/memory/forget", data={"everything": "yes"})
    assert client.get("/api/desk/contract").json()["id"] != desk


def test_strange_input_is_refused(client):
    assert client.post("/api/meetings", data={"idea": "x" * 3001}).status_code == 400
    assert client.post("/api/meetings", data={"idea": IDEA, "place": "moon"}).status_code == 400
    assert client.get("/api/meetings/none").status_code == 404 and client.get("/api/desk/boss").status_code == 404
    for address in ("/api/meetings", "/api/memory/forget"):
        assert client.post(address, data={"idea": IDEA}, headers={"Origin": "https://evil.example"}).status_code == 403


def hold(answers):
    """A meeting with a model that says exactly this, in turns."""
    left = iter(answers)
    meeting = Meeting(IDEA, lambda messages, form=None: {"content": json.dumps({"thought": "", "says": next(left), "about_boss": ""})}, threading.Lock(), random.Random(1))
    return meeting


def test_an_echo_is_not_heard():
    line = "Hosting costs money every single month, so who is going to pay for that?"
    meeting = hold([line, line, "Bo: " + line, line, "Something else entirely: start with paper cards on one table."])
    for one in TEAM[:3]:
        meeting._speak(one, "?", [])
    assert [e["type"] for e in meeting.events] == ["thinking", "said", "thinking", "silent", "thinking", "said"]


def test_numbers_that_nobody_knows_are_marked():
    meeting = hold(["That costs 4711 euros.", "It costs 4711 euros, really.", "Honestly, 4711 euros is my guess."])
    meeting._speak(TEAM[1], "What does it cost?", [])
    assert meeting.events[-1]["doubt"] == ["4711"]


def test_the_model_can_fail(client):
    def broken(messages, form=None):
        return {"content": "no json"}
    server.open_office(broken)
    meeting = client.post("/api/meetings", data={"idea": IDEA}).json()["id"]
    assert rest(client, meeting)[-1]["type"] == "error"


def test_everybody_can_react():
    assert set(REACTIONS) == {one.slug for one in TEAM} == set(server.AGENTS)
    assert all(slug not in others for slug, others in REACTIONS.items())


def test_the_notebook_stays(tmp_path):
    book = Notebook(tmp_path / "notes.json")
    book.add_task("contract", "What does it cost?", {"gym.txt": "49 euros"}, {"conclusion": "The gym asks 49 euros.", "findings": [{"title": "Fee", "explanation": "Once.", "full_line": "49 euros", "source": "gym.txt"}]})
    book.add_task("logs", "What happened?", {"auth.log": "x"}, {"conclusion": "Somebody guessed passwords.", "findings": []})
    assert book.add_fact("The boss is called Sam.") and not book.add_fact("The boss is called Sam!")
    again = Notebook(tmp_path / "notes.json")
    assert again.find("tell me about the gym contract")[0]["who"] == ["contract"] and again.facts == ["The boss is called Sam."]
    assert again.find("a purple elephant") == []
    (tmp_path / "notes.json").write_text("broken")
    assert Notebook(tmp_path / "notes.json").notes == []


def test_days_in_words():
    now = datetime(2026, 12, 29, 12)
    assert [when(d, now) for d in ("2026-12-29T09:05:00", "2026-12-28T23:00:00", "2026-11-03T10:00:00")] == ["today at 09:05", "yesterday", "3 November"]


def test_a_stumble_is_tried_again():
    tries = []

    def chat(messages, tools=None, form=None):
        tries.append(1)
        if len(tries) < 3:
            raise ModelProblem("Ollama gave an error.")
        return {"content": "ok"}

    assert patient(chat, wait=0)([])["content"] == "ok"


def test_sums_are_worked_out_by_code(client):
    give(client, slug="contract", example="gym-trial.txt")
    desk = client.get("/api/desk/contract").json()["id"]
    client.post(f"/api/meetings/{desk}/answer", data={"text": "What is the total of the first year?"})
    steps = [e for e in rest(client, desk) if e["type"] == "step"]
    assert steps[0]["tool"] == "calculate" and calculate("12 * 34.95 + 49").endswith("= 468.40") and calculate("12345.67 * 100").endswith("= 1234567")
    with pytest.raises(ToolError):
        calculate("__import__('os')")


def test_what_is_a_question_for_a_sum():
    assert wants_amount("Viktor, how much would I pay in the first year in total?") and wants_amount("Tell me the difference.")
    assert not wants_amount("I can only spend 100 euros in total. What do I do first?")
    assert tidy("Bo: Those are the four settings I reviewed in Note #12.", "Bo") == "Those are the four settings I reviewed."


def test_the_second_one_is_about_the_last_task(client):
    give(client, slug="study", example="networks.md")
    give(client, slug="contract", example="gym-trial.txt")
    talk = server.app.state.meetings.at_desk("study")
    assert [n["files"] for n in talk._notes_for("Can you explain that second question like I am five?", talk.people)] == [["networks.md"]]


def test_one_answer_is_enough_for_one_question(client):
    meeting = client.post("/api/meetings", data={"idea": "hello to all of you"}).json()["id"]
    before = len(speakers(rest(client, meeting)))
    client.post(f"/api/meetings/{meeting}/answer", data={"text": "do all of you know who i am?"})
    assert before == 9 and len(speakers(rest(client, meeting))) - before <= 3
