"""The notebook of the office: what everybody worked on, what was said in meetings, and what the boss told about himself.

Without it an agent forgets a task the moment it is done. It is one file on this computer, and the boss can
read it and tear pages out in the game.
"""

import json
import re
import threading
from datetime import datetime
from difflib import SequenceMatcher
from pathlib import Path

KEEP_NOTES, KEEP_PAPERS, KEEP_LINES, KEEP_FACTS = 60, 15, 40, 20
MAX_PAPERS = 400_000  # characters of material kept with one task
COMMON = set("""a about after again all also am an and any are as at be been boss but by can could did do does done for from get give go had has have he hello hey hi how i if in
is it its just know last let like look make me more my need no not now of ok okay on one or our out please said say see she should so some task tell than that the their them then there
these they thing think this time to today us was we were what when where which who why will with work worked would yes yesterday you your""".split())


def words(text: str) -> set[str]:
    return {word[:-1] if len(word) > 4 and word.endswith("s") else word for word in re.findall(r"[a-z0-9]{2,}", text.lower())} - COMMON


def when(stamp: str, now: datetime | None = None) -> str:
    """today at 21:40, yesterday, or 12 November"""
    then, now = datetime.fromisoformat(stamp), now or datetime.now()
    days = (now.date() - then.date()).days
    return f"today at {then:%H:%M}" if days == 0 else "yesterday" if days == 1 else f"{then.day} {then:%B}"


class Notebook:
    """path: the file. Without one everything is forgotten when the app stops."""

    def __init__(self, path: Path | None = None):
        self._path, self._lock = path, threading.RLock()
        self.notes: list[dict] = []
        self.threads: dict[str, list[dict]] = {}
        self.facts: list[str] = []
        try:
            data = json.loads(path.read_text("utf-8")) if path and path.exists() else {}
            self.notes, self.threads, self.facts = list(data.get("notes", [])), dict(data.get("threads", {})), list(data.get("facts", []))
        except (OSError, ValueError, AttributeError, TypeError):
            pass  # a broken notebook is an empty one

    def _save(self) -> None:
        if not self._path:
            return
        try:
            new = self._path.with_suffix(".new")
            new.write_text(json.dumps({"notes": self.notes, "threads": self.threads, "facts": self.facts}, ensure_ascii=False), "utf-8")
            new.replace(self._path)  # never half a file
        except OSError:
            pass  # the office also works without saving

    # --- Writing ---

    def _add(self, note: dict) -> dict:
        with self._lock:
            note = {"id": max((n["id"] for n in self.notes), default=0) + 1, "when": datetime.now().isoformat(timespec="seconds")} | note
            self.notes = (self.notes + [note])[-KEEP_NOTES:]
            for old in [n for n in self.notes if n.get("papers")][:-KEEP_PAPERS]:
                old["papers"] = {}  # of old tasks only the report stays
            self._save()
            return note

    def add_task(self, slug: str, question: str, papers: dict[str, str], result: dict) -> dict:
        keep = papers if sum(map(len, papers.values())) <= MAX_PAPERS else {}
        findings = [{key: f.get(key, "") for key in ("title", "explanation", "level", "source", "full_line")} for f in result.get("findings", [])]
        return self._add({"kind": "task", "who": [slug], "question": question, "files": list(papers), "papers": keep, "conclusion": result.get("conclusion", ""),
                          "verdict": (result.get("verdict") or {}).get("text", ""), "findings": findings, "warnings": result.get("warnings", [])})

    def add_meeting(self, who: list[str], subject: str, summary: str, said: str) -> dict:
        return self._add({"kind": "meeting", "who": who, "question": subject, "conclusion": summary, "said": said[-7000:]})

    def add_lines(self, slug: str, lines: list[dict]) -> None:
        with self._lock:
            self.threads[slug] = (self.threads.get(slug, []) + lines)[-KEEP_LINES:]
            self._save()

    def add_fact(self, fact: str) -> bool:
        """Something the boss told about himself."""
        fact = re.sub(r"\s+", " ", fact).strip()[:200]
        with self._lock:
            if len(fact) < 8 or any(SequenceMatcher(None, fact.lower(), old.lower()).ratio() > 0.75 for old in self.facts):
                return False
            self.facts = (self.facts + [fact])[-KEEP_FACTS:]
            self._save()
            return True

    def forget(self, note_id: int = 0, fact: str = "", everything: bool = False) -> None:
        with self._lock:
            if everything:
                self.notes, self.threads, self.facts = [], {}, []
            self.notes = [n for n in self.notes if n["id"] != note_id]
            self.facts = [f for f in self.facts if f != fact]
            self._save()

    # --- Reading ---

    def get(self, note_id: int) -> dict | None:
        return next((n for n in self.notes if n["id"] == note_id), None)

    def of(self, slug: str) -> list[dict]:
        return [n for n in self.notes if slug in n["who"]]

    def find(self, text: str, notes: list[dict] | None = None, most: int = 2, least: int = 1) -> list[dict]:
        """The notes that share the most unusual words with a text, the newest first when they are equal."""
        asked, scored = words(text), []
        for note in self.notes if notes is None else notes:
            head = words(" ".join([note["question"], note["conclusion"], *note.get("files", [])]))
            rest = words(" ".join([f["title"] + " " + f["explanation"] + " " + f["full_line"] for f in note.get("findings", [])] + [note.get("said", "")]))
            if (score := 2 * len(asked & head) + len(asked & (rest - head))) >= least:
                scored.append((score, note["id"], note))
        return [note for *_, note in sorted(scored, key=lambda s: s[:2], reverse=True)[:most]]

    @staticmethod
    def line(note: dict, names: dict[str, str]) -> str:
        """One note in one line, to choose from."""
        people = ", ".join(names.get(s, s) for s in note["who"]) if len(note["who"]) < 9 else "everybody"
        about = f"{', '.join(note['files'][:3])}: " if note.get("files") else ""
        kind = "talked with the boss about" if note["kind"] == "meeting" else "worked on"
        return f"#{note['id']} ({when(note['when'])}) {people} {kind} {about}{note['question'][:140]} -> {note['conclusion'][:220]}"

    @staticmethod
    def page(note: dict, names: dict[str, str]) -> str:
        """The whole note."""
        head = f"Note #{note['id']}, {when(note['when'])}, by {', '.join(names.get(s, s) for s in note['who'])}."
        if note["kind"] == "meeting":
            return f"{head}\nA meeting about: {note['question']}\nIn short: {note['conclusion']}\nWhat was said:\n{note.get('said', '')[-3500:]}"
        found = "\n".join(f"- {f['title']}{' (' + f['level'] + ')' if f['level'] else ''}: {f['explanation']} [{f['source']}: \"{f['full_line'][:260]}\"]" for f in note["findings"])
        parts = [head, f"The task: {note['question']}", f"Material: {', '.join(note['files']) or 'none, this was a question'}", f"Verdict: {note['verdict']}" if note["verdict"] else "",
                 f"Conclusion: {note['conclusion']}", f"Findings:\n{found}" if found else "No findings.", "Fixed rules warned: " + "; ".join(note["warnings"][:8]) if note["warnings"] else ""]
        return "\n".join(part for part in parts if part)
