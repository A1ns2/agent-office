"""Answers questions about a table. Code does all the counting, because models are bad at it."""

import csv
import io
import re
from collections import defaultdict

from agents.engine import Agent, Session
from agents.tools import ToolError

MANY = 15  # rows or groups in one answer


def number(text: str) -> float | None:
    """Reads 1,250.50 and 1.250,50 and € 12. Returns None when it is no number."""
    text = re.sub(r"[€$£%\s]", "", text)
    if not re.fullmatch(r"-?\d[\d.,]*", text):
        return None
    if "," in text and "." in text:
        text = text.replace(",", "") if text.rfind(".") > text.rfind(",") else text.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"-?\d{1,3}(,\d{3})+", text):
        text = text.replace(",", "")
    else:
        text = text.replace(",", ".")
    try:
        return float(text)
    except ValueError:
        return None


def show(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".") if value % 1 else str(int(value))


def read_table(text: str) -> tuple[list[str], list[dict[str, str]]]:
    lines = text.strip("\ufeff\n ")
    first = lines.split("\n")[0]
    mark = max(",;\t|", key=first.count)
    rows = [[cell.strip() for cell in row] for row in csv.reader(io.StringIO(lines), delimiter=mark) if any(cell.strip() for cell in row)]
    if len(rows) < 2 or len(rows[0]) < 2:
        return [], []
    names = []
    for i, name in enumerate(rows[0], 1):
        name = name or f"column {i}"
        names.append(name if name not in names else f"{name} {i}")
    return names, [dict(zip(names, row + [""] * (len(names) - len(row)))) for row in rows[1:]]


EARNED, SPENT = {"income", "revenue", "in", "earned", "credit"}, {"expense", "expenses", "cost", "costs", "out", "spent", "debit"}


def all_totals(text: str, most: int = 60, skip: tuple[str, ...] = ()) -> list[str]:
    """Every total that somebody could ask about in a talk, worked out before the talk starts."""
    names, rows = read_table(text)
    values = {name: {row[name] for row in rows} for name in names}
    groups = [name for name in names if name not in skip and 2 <= len(values[name]) <= 8 and len(values[name]) < len(rows) and all(number(v) is None for v in values[name])]
    numbers = [name for name in names if all(number(v) is not None for v in values[name])]
    lines = []
    for column in numbers:
        def total(**where: str) -> tuple[float, int]:
            found = [number(row[column]) for row in rows if all(row[k] == v for k, v in where.items())]
            return sum(found), len(found)

        for i, one in enumerate(groups):
            order = list(dict.fromkeys(row[one] for row in rows))
            for value in order:
                lines.append(f"{column} where {one} = {value}: {show(total(**{one: value})[0])}")
            for other in groups[i + 1:]:
                for value in order:
                    for second in dict.fromkeys(row[other] for row in rows):
                        amount, many = total(**{one: value, other: second})
                        if many:
                            lines.append(f"{column} where {one} = {value} and {other} = {second}: {show(amount)}")
        for kind in groups:
            earned, spent = ([v for v in values[kind] if v.lower() in side] for side in (EARNED, SPENT))
            if len(earned) == len(spent) == 1:
                for one in groups:
                    if one != kind and all(total(**{one: v, kind: k})[1] for v in values[one] for k in (earned[0], spent[0])):
                        for value in dict.fromkeys(row[one] for row in rows):
                            lines.append(f"profit ({earned[0]} minus {spent[0]}) where {one} = {value}: {show(total(**{one: value, kind: earned[0]})[0] - total(**{one: value, kind: spent[0]})[0])}")
    if len(lines) <= most:
        return lines
    return all_totals(text, most, (*skip, max(groups, key=lambda name: len(values[name]))))  # without the column with the most different words


def start(documents: dict[str, str]) -> Session:
    tables = {name: table for name, text in documents.items() if (table := read_table(text))[0]}
    session = Session(tools=[], sources=dict(documents))
    results: list[str] = []

    def keep(text: str) -> str:
        """What was calculated is material too, so a finding can quote it."""
        results.extend(line for line in text.split("\n") if line not in results)
        session.sources["calculations"] = "\n".join(results)
        return text

    def column(name: str) -> tuple[str, list[dict[str, str]]]:
        for names, rows in tables.values():
            for own in names:
                if own.lower() == name.strip().lower():
                    return own, rows
        have = "; ".join(", ".join(names) for names, _ in tables.values())
        raise ToolError(f"There is no column named {name}. The columns are: {have or 'none, because this is not a table'}.")

    def only(rows: list[dict[str, str]], where: str) -> list[dict[str, str]]:
        """where looks like: month = November and kind = expense"""
        for part in filter(None, (p.strip() for p in re.split(r"\s+(?:and|&&?)\s+|\s*[,;]\s*", where, flags=re.IGNORECASE))):
            match = re.fullmatch(r"(.+?)\s*(==?|\bcontains\b|\bis\b|>|<)\s*(.+)", part, re.IGNORECASE)
            if not match:
                raise ToolError("Write a condition like this: month = November and kind = expense")
            name, how, value = match.groups()
            own, value = column(name.strip("\"'` "))[0], value.strip("\"'` ")
            before, how = rows, {"==": "=", "is": "="}.get(how.lower(), how.lower())
            if how in "<>":
                limit = number(value)
                if limit is None:
                    raise ToolError(f"{value} is not a number.")
                rows = [r for r in rows if (n := number(r.get(own, ""))) is not None and (n > limit if how == ">" else n < limit)]
            else:
                rows = [r for r in rows if (r.get(own, "").lower() == value.lower() if how == "=" else value.lower() in r.get(own, "").lower())]
            if before and not rows:
                kinds = list(dict.fromkeys(r.get(own, "") for r in before))
                raise ToolError(f"No row has {own} {how} {value}. Values of {own} are: {', '.join(kinds[:12])}.")
        return rows

    def look_at_table() -> str:
        """Shows the columns, how many rows there are, what is in every column, and the first rows. Start with this."""
        if not tables:
            raise ToolError("This is not a table. Ask for a CSV file with names in the first line.")
        parts = []
        for name, (names, rows) in tables.items():
            parts.append(f"{name}: {len(rows)} rows")
            for own in names:
                values = [row[own] for row in rows if row[own]]
                numbers = [n for n in map(number, values) if n is not None]
                if numbers and len(numbers) >= len(values) * 0.9:
                    parts.append(f"{own}: numbers from {show(min(numbers))} to {show(max(numbers))}")
                else:
                    kinds = list(dict.fromkeys(values))
                    parts.append(f"{own}: {len(kinds)} different values, such as {', '.join(kinds[:6])}")
            parts += ["First rows:"] + [", ".join(f"{k}={v}" for k, v in row.items()) for row in rows[:3]]
        return "\n".join(parts)

    def add_up(number_column: str, per_column: str = "", where: str = "") -> str:
        """Adds up a column with numbers, in total or per value of another column. where is optional, for example: month = November"""
        own, rows = column(number_column)
        rows, tail = only(rows, where), f" where {where.strip()}" if where.strip() else ""
        per = column(per_column)[0] if per_column.strip() else ""
        sums, counts, bad = defaultdict(float), defaultdict(int), 0
        for row in rows:
            value = number(row[own])
            if value is None:
                bad += bool(row[own])
                continue
            sums[row.get(per, "") if per else ""] += value
            counts[row.get(per, "") if per else ""] += 1
        if not sums:
            raise ToolError(f"No numbers in {own}{tail}.")
        total, amount = sum(sums.values()), sum(counts.values())
        out = [f"Total of {own}{tail}: {show(total)} in {amount} rows, on average {show(round(total / amount, 2))}"]
        if per:
            best = sorted(sums, key=lambda k: -sums[k])
            out += [f"{own} for {per} {key or '(empty)'}{tail}: {show(sums[key])} in {counts[key]} rows" for key in best[:MANY]]
            if len(best) > MANY:
                out.append(f"({len(best) - MANY} smaller groups are left out)")
        if bad:
            out.append(f"{bad} values in {own} are not numbers and were left out")
        return keep("\n".join(out))

    def compare(number_column: str, split_column: str, first: str, second: str, per_column: str, where: str = "") -> str:
        """Compares two periods or groups: adds up a column for both, and shows per group what changed the most. Example: number_column amount, split_column month, first October, second November, per_column category."""
        own, _ = column(number_column)
        split, rows = column(split_column)
        per, rows = column(per_column)[0], only(rows, where)
        sides = []
        for value in (first, second):
            side = defaultdict(float)
            for row in only(rows, f"{split} = {value}"):
                if (n := number(row[own])) is not None:
                    side[row.get(per, "")] += n
            sides.append(side)
        a, b = sides
        changes = sorted(a.keys() | b.keys(), key=lambda k: -abs(b[k] - a[k]))
        tail = f" where {where.strip()}" if where.strip() else ""

        def line(name: str, old: float, new: float) -> str:
            way = "no change" if new == old else f"{'up' if new > old else 'down'} {show(round(abs(new - old), 2))}"
            return f"{own} for {name}{tail}: {first} {show(round(old, 2))}, {second} {show(round(new, 2))}, {way}"

        return keep("\n".join([line(f"{per} {key or '(empty)'}", a[key], b[key]) for key in changes[:MANY]]))

    def count_rows(per_column: str, where: str = "") -> str:
        """Counts how often every value of a column appears. where is optional, for example: amount > 100"""
        own, rows = column(per_column)
        rows, tail, counts = only(rows, where), f" where {where.strip()}" if where.strip() else "", defaultdict(int)
        for row in rows:
            counts[row[own]] += 1
        return keep("\n".join([f"{len(rows)} rows{tail}"] + [f"{own} {key or '(empty)'}{tail}: {count} rows" for key, count in sorted(counts.items(), key=lambda item: -item[1])[:MANY]]))

    def highest_rows(number_column: str, where: str = "", lowest: str = "no") -> str:
        """Shows the ten rows with the highest numbers in a column. Set lowest to yes for the lowest ones."""
        own, rows = column(number_column)
        rows = [r for r in only(rows, where) if number(r[own]) is not None]
        rows.sort(key=lambda r: number(r[own]), reverse=lowest.lower() != "yes")
        return keep("\n".join(", ".join(f"{k}={v}" for k, v in row.items()) for row in rows[:10]) or "No rows.")

    session.tools = [look_at_table, add_up, compare, count_rows, highest_rows]
    return session


AGENT = Agent(
    slug="data",
    name="Data agent",
    job="Answers questions about a table and does the counting",
    give="A table as a CSV file. Excel can save one",
    get="An answer in plain words, with the numbers that prove it",
    instructions="""You answer questions about a table, like a careful bookkeeper.
Start with look_at_table. Then use the other tools to calculate. Never calculate yourself: every number in your answer must come from a tool.
For a question about a difference or a change, use compare. For a question about the biggest or the total, use add_up. The number of rows says nothing about money, so never use it to explain an amount.
If a table has both income and expenses, keep them apart. Earning less can come from less income and from more costs, so look at both.
If a tool gives an error, read it and try again. Look for what explains the answer: which group is the biggest, and what changed the most. Then look at the rows of that group for the reason.
Say what a number is only when the table says so: an amount of money has no unit when the table does not name one, so never call it "units" or "pieces".
The conclusion answers the question, and names the biggest causes with their amounts. Name the group that changed the most, not only the totals: "repairs cost 2670" says more than "expenses went up".
For findings, copy one line from a tool result as the quote, and use "calculations" as the source.""",
    start=start,
    task="What stands out in this table? Name the biggest groups and anything that looks strange.",
    task_label="What do you want to know?",
    finding_title="title: one fact with its number",
    finding_text="explanation: what this means for the question, in one sentence",
    result_word="Numbers",
    needs_findings=True,
)
