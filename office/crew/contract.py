"""Reads a contract or terms, and shows what you agree to. Fixed rules point at sentences that often cost money."""

import re

from agents.engine import Agent, Session
from agents.library.reading import reading_tools

MONEY = r"(?:€|\$|£|EUR|USD)\s?\d|\d\s?(?:euros?|dollars?|EUR|USD)\b"
# What to look for, and in which sentences it hides
WATCH = {
    "It renews by itself": r"(automatic\w*|tacit\w*|by itself).{0,60}(renew|extend|prolong|continu)|(renew|extend|prolong)\w*.{0,60}(automatic|tacit|by itself|unless)",
    "Notice period": r"\bnotice\b|(cancel|terminat)\w*.{0,80}(day|week|month)s?\b",
    "Extra costs": rf"(fee|fine|penalt|charge|deposit|surcharge|administration)\w*.{{0,120}}({MONEY}|\d+\s?%)|({MONEY}|\d+\s?%).{{0,120}}(fee|fine|penalt|charge|deposit|surcharge)",
    "The price can change": r"(price|rate|fee|rent)s?\b.{0,80}(change|increase|adjust|raise|index)|(change|increase|adjust|raise)\w*.{0,60}(price|rate|fee|rent)",
    "They are not responsible": r"not (be )?(liable|responsible)|no liability|liability.{0,40}(exclud|limit)|at your own risk",
    "Your data goes to others": r"(share|sell|pass|transfer)\w*.{0,60}(data|details|information).{0,60}(partner|third|others)|(data|details|information).{0,60}(share|sell|pass)\w*.{0,60}(partner|third|others)",
    "They can change the rules": r"(change|amend|modify)\w*.{0,60}(terms|conditions|agreement|rules)",
}


def sentences(text: str) -> list[str]:
    return [part.strip() for line in text.split("\n") for part in re.split(r"(?<=[.!?;])\s+(?=[A-Z(])", line) if len(part.strip()) > 8]


def watch(documents: dict[str, str]) -> dict[str, list[str]]:
    found = {}
    for title, pattern in WATCH.items():
        hits = [s for text in documents.values() for s in sentences(text) if re.search(pattern, s, re.IGNORECASE)]
        if hits:
            found[title] = hits[:4]
    return found


def start(documents: dict[str, str]) -> Session:
    list_files, read_file, search = reading_tools(documents)
    found = watch(documents)

    def careful_sentences() -> str:
        """Shows sentences that often surprise people: costs, notice periods, automatic renewal, and changes. Fixed rules chose them, so read the contract as well."""
        return "\n\n".join(f"{title}:\n" + "\n".join(hits) for title, hits in found.items()) or "Fixed rules found nothing. Read the contract yourself."

    return Session(tools=[read_file, careful_sentences, search, list_files], sources=documents)


AGENT = Agent(
    slug="contract",
    name="Contract agent",
    job="Reads the fine print before you sign. It is no lawyer",
    give="A contract, or the terms of a website, as text",
    get="What it costs, how you get out, and what could surprise you, with the exact sentence",
    instructions="""You read contracts for somebody who is about to sign, and explain them in plain words.
Read the whole contract, and look at the careful sentences. Report what costs money, how long it lasts, how and when you can stop, what happens automatically, and which rights the other side keeps for itself.
Say what it means for the person who signs. Use the exact amounts and periods from the text.
The conclusion answers the question first, and names the most important amounts, periods and dates. Never write only that there are "fees" or "conditions": say which and how much.
If the question is about money or about stopping, start with that.
level: high for things that cost a lot or that you cannot undo, medium for things to plan for, low for things that are good to know.
Do not say if somebody should sign, and do not give legal advice. Only say what the text says. Do not invent terms that are missing.""",
    start=start,
    task="What should I know before I sign this?",
    task_label="What do you want to know?",
    levels=("high", "medium", "low"),
    finding_title="title: what you agree to, in a few words",
    finding_text="explanation: what this means for the person who signs, in one or two sentences",
    result_word="Fine print",
    needs_findings=True,
)
