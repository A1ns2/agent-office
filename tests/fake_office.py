"""Starts the real game with a stand-in for the AI model, to test the game without Ollama."""

import json
import os
import random
import re
import sys
import time
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).parent.parent))
from office import server  # noqa: E402

PLANS = {
    "phishing: a message": (["read_message", "check_sender", "check_links", "check_attachments"], None),
    "You investigate log files": (["overview"], None),
    "practice questions": ([("read_file", {"file": "networks.md"})], {"title": "What is a port?", "explanation": "A number for a program.", "quote": "A port is a number that tells the computer which program a packet is for."}),
    "review source code": ([("read_file", {"file": "shop.py"})], {"title": "Command injection", "explanation": "An attacker can run commands.", "quote": 'return subprocess.check_output("ping -c 1 " + host, shell=True)', "level": "high"}),
    "questions with Wikipedia": ([], None),
    "questions about a table": (["look_at_table", ("add_up", {"number_column": "amount", "per_column": "category", "where": "month = November"})], {"title": "Repairs were 2670", "explanation": "The machine broke.", "source": "calculations", "quote": "amount for category repairs where month = November: 2670 in 2 rows"}),
    "read contracts": ([("read_file", {"file": "gym-trial.txt"}), "careful_sentences"], {"title": "It renews", "explanation": "You must cancel in time.", "quote": "After the first 12 months the agreement is automatically extended by periods of 6 months.", "level": "high"}),
    "check settings files": (["check_settings"], {"title": "Root can log in", "explanation": "Write PermitRootLogin no.", "quote": "PermitRootLogin yes", "level": "high"}),
    "compare a job advert": ([("read_file", {"file": "cv.md"}), ("read_file", {"file": "vacancy.md"}), "compare_names"], {"title": "Python", "explanation": "The CV shows it.", "quote": "Python, Linux, Wireshark, basic networking", "level": "fits"}),
}


def chat(messages, tools=None, form=None):
    time.sleep(float(os.environ.get("THINKING", "0.3")))
    if form and "comes_from" in form["properties"]:
        return {"content": json.dumps({"comes_from": "", "protection": "", "real": True})}
    if form and "meaning" in form["properties"]:
        said = re.search(r'The boss now says: "(.*)"$', messages[1]["content"], re.DOTALL)[1]
        notes = [int(n) for n in re.findall(r"^#(\d+)", messages[1]["content"], re.MULTILINE)] if "earlier" in said else []
        kind = "small talk" if said.lower().startswith(("hello", "do you know")) else "earlier work" if notes else "question" if "?" in said else "new idea"
        fact = re.search(r"my name is (\w+)", said)
        return {"content": json.dumps({"meaning": "The boss wants something.", "kind": kind, "everybody": "all" in said.split(), "who": form["properties"]["who"]["items"]["enum"][:2], "notes": notes[-1:], "about_boss": f"The boss is called {fact[1]}." if fact else ""})}
    if form and "search" in form["properties"]:
        return {"content": json.dumps({"lines": "", "sums": ["12 * 34.95 + 49"] if "total" in messages[1]["content"] else [], "search": True})}
    if form and "says" in form["properties"]:
        name = re.search(r"You are (\w+)\.", messages[0]["content"])[1]
        said = messages[1]["content"]
        about = re.search(r"React to (\w+)", said)
        words = "paper lamp river seven window garden quiet market bridge orange winter table music early corner simple yellow travel candle forest".split()
        mixed = random.Random(name + said[-90:] + str(len(messages))).sample(words, 9)
        fact = re.search(r"my name is (\w+)", said)
        return {"content": json.dumps({"thought": "Hm.", "says": f"{f'{about[1]} forgot something:' if about else 'My first thought:'} {' '.join(mixed)}.", "about_boss": f"The boss is called {fact[1]}." if fact else ""})}
    if tools and "Agent Office" in messages[0]["content"]:  # somebody looks at an old task again
        if any(m["role"] == "tool" for m in messages):
            return {"content": "I know enough."}
        return {"tool_calls": [{"function": {"name": next(t["function"]["name"] for t in tools if not t["function"]["parameters"].get("required")), "arguments": {}}}]}
    if form and "next" in form["properties"]:
        return {"content": json.dumps({"summary": "The team likes it.", "ideas": [{"who": "Bo", "text": "Start small."}], "risks": [{"who": "Marlow", "text": "Cheaters."}], "questions": ["Who pays?"], "next": ["Ask five people."]})}
    steps, finding = next(plan for key, plan in PLANS.items() if key in messages[0]["content"])
    used = [m["content"] for m in messages if m["role"] == "tool"]
    if len(used) < len(steps):
        step = steps[len(used)]
        name, arguments = step if isinstance(step, tuple) else (step, {})
        return {"tool_calls": [{"function": {"name": name, "arguments": arguments}}]}
    if not form:
        return {"content": "ready"}
    result = {"conclusion": "This is a test.", "findings": [{"source": "", "level": "low"} | finding] if finding else []}
    seen = "\n".join(used)
    if "verdict" in form["properties"]:
        options = form["properties"]["verdict"]["enum"]
        if link := re.search(r"Warning: A link shows .*", seen):
            result |= {"verdict": options[2], "findings": [{"title": "Fake link", "explanation": "It goes somewhere else.", "source": "links", "quote": link[0]}]}
        else:
            result["verdict"] = options[0]
    return {"content": json.dumps(result)}


if __name__ == "__main__":
    server.open_office(chat)
    server.model.__globals__["httpx"] = type("NoOllama", (), {"get": lambda *a, **k: type("R", (), {"json": lambda s: {"models": [{"name": server.OLLAMA_MODEL}]}})(), "HTTPError": OSError})
    uvicorn.run(server.app, host="127.0.0.1", port=int(os.environ.get("PORT", "8200")), log_level="warning")
