"""Compares a CV with a job advert, so you know what to show and what to learn."""

import re

from agents.engine import Agent, Session
from agents.library.reading import reading_tools
from agents.tools import ToolError

ADVERT = re.compile(r"\b(we are looking for|we offer|you have|your profile|requirements|vacancy|apply|we ask|about the job)\b", re.IGNORECASE)
CV = re.compile(r"\b(education|work experience|experience|skills|curriculum|languages|hobbies|references|about me)\b", re.IGNORECASE)
# Words with a capital, a number or a plus are often names of tools: Python, ISO 27001, C++, CCNA
NAME = re.compile(r"\b(?:[A-Z][\w+#.]*[A-Z+#\d][\w+#]*|[A-Z][a-z]{2,}(?:\s(?:\d{4,}|[A-Z][a-z]+))?)")
COMMON = set("the we you your our this that they and for with from what who are have has will can about apply send please monday tuesday wednesday thursday friday january february march april may june july august september october november december vacancy requirements offer job work team company".split())


def which(documents: dict[str, str]) -> tuple[str, str]:
    """The names of the advert and of the CV."""
    if len(documents) != 2:
        return "", ""
    names = list(documents)
    score = {}
    for name in names:
        text = documents[name]
        score[name] = len(ADVERT.findall(text)) - len(CV.findall(text)) + 5 * bool(re.search(r"vacanc|job|advert", name, re.IGNORECASE)) - 5 * bool(re.search(r"\bcv\b|resume", name, re.IGNORECASE))
    advert = max(names, key=score.get)
    return advert, next(name for name in names if name != advert)


def start(documents: dict[str, str]) -> Session:
    list_files, read_file, search = reading_tools(documents)
    advert, cv = which(documents)

    def compare_names() -> str:
        """Lists the names of tools, certificates and languages in the job advert, and says which ones are also in the CV."""
        if not advert:
            raise ToolError("This needs exactly two files: the job advert and the CV. Read what there is and compare it yourself.")
        names = {}
        for line in documents[advert].splitlines():
            for name in NAME.findall(line):
                if name.lower() not in COMMON and name.split()[0].lower() not in COMMON:
                    names.setdefault(name.lower(), name)
        text = documents[cv].lower()
        has = [n for k, n in names.items() if re.search(rf"(?<!\w){re.escape(k)}(?!\w)", text)]
        lacks = [n for k, n in names.items() if n not in has]
        return f"The advert is {advert} and the CV is {cv}.\nIn both: {', '.join(has) or 'nothing'}\nOnly in the advert: {', '.join(lacks) or 'nothing'}\nThis only compares words. The CV can say the same thing in other words, so read both."

    return Session(tools=[read_file, compare_names, search, list_files], sources=documents)


AGENT = Agent(
    slug="jobs",
    name="Career agent",
    job="Compares your CV with a job advert",
    give="Two text files: the job advert and your CV",
    get="What fits, what is missing, and the lines that show it",
    instructions="""You help somebody who wants to apply for a job. You compare a job advert with a CV.
Read both files completely, and then use compare_names. Go through the things the advert asks for, one by one.
level: "fits" when the CV shows it, "partly" when the CV shows something close, "missing" when the CV does not show it.
For "fits" and "partly" quote the line of the CV that shows it. For "missing" quote the line of the advert that asks for it.
If one line of the advert asks for two things, such as "Windows and Microsoft 365", look for each of them. When only one is in the CV, the level is "partly", and you say which one is missing.
Be honest and kind. Never invent experience, and never tell somebody to write something that is not true. The conclusion says how well it fits, and names the one thing to improve first.""",
    start=start,
    task="How well does this CV fit the job, and what is missing?",
    task_label="What do you want to know?",
    levels=("missing", "partly", "fits"),
    finding_title="title: what the job asks for, in a few words",
    finding_text="explanation: how the CV shows it, or what to do about it, in one or two sentences",
    result_word="What the job asks",
    needs_findings=True,
)
