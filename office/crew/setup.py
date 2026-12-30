"""Checks the settings of a server or an app. Fixed rules know the famous mistakes, and the model explains them."""

import re

from agents.engine import Agent, Session
from agents.library.reading import reading_tools

SECRET = r"(password|passwd|secret|api_?key|token)\w*"
# How serious (2 is dangerous), what is wrong, and how you see it in one line
RULES = [
    (2, "The administrator (root) can log in directly", r"^\s*PermitRootLogin\s+yes\b"),
    (2, "Accounts without a password can log in", r"^\s*PermitEmptyPasswords\s+yes\b"),
    (1, "Logging in with only a password is allowed, so passwords can be guessed", r"^\s*PasswordAuthentication\s+yes\b"),
    (1, "Many wrong passwords are allowed per connection", r"^\s*MaxAuthTries\s+([7-9]|\d\d+)\b"),
    (2, "The old and broken SSH version 1 is on", r"^\s*Protocol\s+.*\b1\b"),
    (1, "Programs with a window are sent over the connection (X11), which is rarely needed", r"^\s*X11Forwarding\s+yes\b"),
    (2, "The container has all rights on the computer", r"^\s*privileged:\s*true"),
    (2, "The container can control Docker itself, and with that the whole computer", r"docker\.sock"),
    (1, "The container shares the network of the computer", r"network_mode:\s*[\"']?host"),
    (2, "A database port is open to the whole network", r"^\s*-\s*[\"']?(0\.0\.0\.0:)?(3306|5432|6379|27017|9200|1433):\d+"),
    (2, "A password or key is written in the file", rf"^\s*-?\s*[\"']?\w*{SECRET}[\"']?\s*[:=]\s*[\"']?(?!\$|<|\{{|changeme_later|no\b|yes\b|true\b|false\b)[^\s\"'#]{{4,}}"),
    (1, "Debug mode is on, which shows the inside of the app to visitors", r"\bdebug\w*\s*[:=]\s*[\"']?(true|1|on|yes)\b"),
    (1, "Old encryption is allowed", r"^\s*ssl_protocols\b.*\b(SSLv\d|TLSv1(\.1)?)(?![.\d])"),
    (1, "Everybody can see the list of files in a folder", r"^\s*autoindex\s+on\b|Options\s+.*(?<!-)Indexes"),
    (1, "Any website may read the answers", r"Access-Control-Allow-Origin[\"']?[:\s]+[\"']?\*"),
    (2, "Files are readable and writable for everybody", r"\bchmod\s+(-R\s+)?0?777\b"),
    (1, "The newest image is used without a fixed version, so it can change by itself", r"^\s*image:\s*\S+:latest\b"),
    (1, "Traffic goes to visitors without encryption", r"^\s*listen\s+80\b(?!.*(ssl|return))"),
]


def risky(documents: dict[str, str]) -> list[tuple[int, str, str, str]]:
    found = []
    for name, text in documents.items():
        for line in text.splitlines():
            if re.match(r"\s*(#|//|;)", line):
                continue  # switched off, or a comment
            for weight, why, pattern in RULES:
                if re.search(pattern, line, re.IGNORECASE):
                    found.append((weight, why, name, line.strip()))
    return sorted(found, key=lambda item: -item[0])


def hide(line: str) -> str:
    """Passwords do not have to be repeated in a warning."""
    return re.sub(rf"({SECRET}[\"']?\s*[:=]\s*[\"']?)([^\s\"']{{2}})[^\s\"']+", r"\1\3...", line, flags=re.IGNORECASE)


def start(documents: dict[str, str]) -> Session:
    list_files, read_file, search = reading_tools(documents)
    found = risky(documents)

    def check_settings() -> str:
        """Compares every line with a list of famous mistakes. Lines that start with # are off, and are skipped."""
        if not found:
            return "Fixed rules found no famous mistakes. Read the file for things that they do not know."
        return "\n".join(f"{name}: {line}\n  {'Dangerous' if weight == 2 else 'Weak'}: {why}." for weight, why, name, line in found)

    return Session(tools=[check_settings, read_file, search, list_files], sources=documents,
                   warnings=[f"{why}: {hide(line)}" for _, why, _, line in found],
                   lowest_verdict=max((weight for weight, *_ in found), default=0),
                   harmless=lambda line: bool(re.match(r"\s*(#|//|;)", line)))


AGENT = Agent(
    slug="setup",
    name="Settings agent",
    job="Checks the settings of a server or app for unsafe choices",
    give="A settings file, such as sshd_config, docker-compose.yml or nginx.conf",
    get="Unsafe settings with the exact line, and what to write there",
    instructions="""You check settings files for unsafe choices, like an administrator who takes over a server.
Read every file and use check_settings. Report each unsafe setting once, with its line, what an attacker could do, and the safer value to write there.
A line that starts with # is switched off: it is not a mistake. Settings that are safe are not findings, so never list them.
If nothing is unsafe, findings is empty and the conclusion says so.""",
    start=start,
    task="Which settings in this file are unsafe, and how do I repair them?",
    task_label="Anything special to look for?",
    verdicts=("looks fine", "weak settings", "dangerous settings"),
    levels=("high", "medium", "low"),
    finding_title="title: the unsafe setting in a few words",
    finding_text="explanation: what an attacker could do, and the exact safer line, in two short sentences",
    result_word="Unsafe settings",
    check_numbers=False,
)
