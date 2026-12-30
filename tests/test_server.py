import json
import re
import time
from pathlib import Path

import httpx
import pytest
from fake_office import chat
from fastapi.testclient import TestClient

from office import server

HOME = "http://localhost:8200"
STAFF_FILE = (Path(server.STATIC) / "game/staff.js").read_text("utf-8")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("THINKING", "0")
    server.open_office(chat)
    return TestClient(server.app, base_url=HOME, headers={"Origin": HOME})


def wait(client, task):
    for _ in range(200):
        data = client.get(f"/api/tasks/{task}").json()
        if data["finished"]:
            return data["events"]
        time.sleep(0.02)
    raise AssertionError("not finished")


def test_page_and_every_file_it_needs(client):
    page = client.get("/")
    assert "script-src 'self'" in page.headers["content-security-policy"]
    assert page.headers["referrer-policy"] == "same-origin"
    for address in re.findall(r'(?:src|href)="(/static/[^"]+)"', page.text):
        assert client.get(address).status_code == 200, address
    for name in re.findall(r"url\(([^)]+)\)", client.get("/static/style.css").text):
        assert client.get(f"/static/{name}").status_code == 200, name
    assert client.get("/health").json() == {"status": "ok"}


def test_staff_matches_the_people_in_the_game(client):
    staff = {agent["slug"]: agent for agent in client.get("/api/staff").json()}
    for slug, agent in staff.items():
        assert f"  {slug}: {{" in STAFF_FILE and agent["get"]
    for slug, example in re.findall(r'agent: "(\w+)", example: "([^"]+)"', STAFF_FILE):
        assert example in staff[slug]["examples"]
    assert len(staff) == 9


@pytest.mark.parametrize(("slug", "example", "found"), [("data", "cafe.csv", "Repairs"), ("contract", "gym-trial.txt", "renews"), ("setup", "sshd_config", "Root"), ("jobs", "first-job", "Python")])
def test_the_crew_solves_its_examples(client, slug, example, found):
    task = client.post("/api/tasks", data={"slug": slug, "example": example}).json()["id"]
    last = wait(client, task)[-1]
    assert last["type"] == "result" and found in last["findings"][0]["title"], last


def test_complete_task(client):
    task = client.post("/api/tasks", data={"slug": "phishing", "example": "parcel.eml"}).json()["id"]
    events = wait(client, task)
    assert events[-1]["type"] == "result" and events[-1]["verdict"]["weight"] == 2
    assert client.get(f"/api/tasks/{task}?after=4").json()["events"][0]["type"] == "writing"


def test_uploaded_file(client):
    note = b"A port is a number that tells the computer which program a packet is for."
    answer = client.post("/api/tasks", data={"slug": "study"}, files={"files": ("networks.md", note)})
    assert wait(client, answer.json()["id"])[-1]["findings"][0]["source"] == "networks.md"


@pytest.mark.parametrize(("data", "message"), [
    ({"slug": "study"}, "Paste a text"), ({"slug": "research"}, "Type a question"), ({"slug": "logs", "example": "../../secret"}, "does not exist"),
    ({"slug": "logs", "text": "x", "question": "x" * 501}, "under 500"),
])
def test_wrong_input_is_explained(client, data, message):
    answer = client.post("/api/tasks", data=data)
    assert answer.status_code == 400 and message in answer.json()["problem"]


def test_unknown_things(client):
    assert client.post("/api/tasks", data={"slug": "boss"}).status_code == 404
    assert client.get("/api/tasks/nothing").status_code == 404


def test_other_websites_are_refused(client):
    for origin in ("https://evil.example", "null", ""):
        assert client.post("/api/tasks", data={"slug": "logs", "text": "x"}, headers={"Origin": origin}).status_code == 403
    assert TestClient(server.app, base_url="http://evil.example").get("/").status_code == 400


def test_every_agent_can_have_one_task(client, monkeypatch):
    monkeypatch.setenv("THINKING", "0.5")
    codes = [client.post("/api/tasks", data={"slug": "logs", "text": "x"}).status_code for _ in range(len(server.AGENTS) + 1)]
    assert codes == [200] * len(server.AGENTS) + [400]


@pytest.mark.parametrize(("answer", "ready", "message"), [
    ({"models": [{"name": server.OLLAMA_MODEL}]}, True, ""), ({"models": [{"name": "other:1b"}]}, False, "ollama pull"), ({}, False, "Start Ollama"), (None, False, "Start Ollama"),
])
def test_model_check(client, monkeypatch, answer, ready, message):
    def get(*args, **kwargs):
        if answer is None:
            raise httpx.ConnectError("no")
        return httpx.Response(200, content=json.dumps(answer))

    monkeypatch.setattr(server.httpx, "get", get)
    data = client.get("/api/model").json()
    assert data["ready"] is ready and message in data["problem"]


def test_the_game_knows_when_the_model_works(client):
    assert client.get("/api/busy").json() == {"busy": False}
    with server.app.state.desks._model:
        assert client.get("/api/busy").json() == {"busy": True}
