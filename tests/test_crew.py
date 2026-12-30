"""The tools of the crew. No AI model is needed: these are the parts that must always be right."""

from pathlib import Path

import pytest

from office.server import CREW, read_example  # first, because it knows where the engine is

from agents.tools import ToolError  # isort: skip


def tools(slug, documents):
    session = CREW[slug].start(documents)
    return session, {tool.__name__: tool for tool in session.tools}


@pytest.fixture
def cafe():
    return tools("data", read_example("data", "cafe.csv"))


@pytest.mark.parametrize("where", ["month = November and kind = income", "month = November AND kind = income", "month == 'november', kind is income"])
def test_sums_with_conditions(cafe, where):
    assert "Total of amount" in cafe[1]["add_up"]("amount", "", where) and ": 9553 in 8 rows" in cafe[1]["add_up"]("amount", "", where)


def test_compare_two_months(cafe):
    lines = cafe[1]["compare"]("amount", "month", "October", "November", "category").split("\n")
    assert lines[0] == "amount for category sales: October 13946, November 9553, down 4393"
    assert lines[1] == "amount for category repairs: October 0, November 2670, up 2670"
    assert lines[0] in cafe[0].sources["calculations"]  # so a finding can quote it


def test_wrong_questions_get_a_useful_answer(cafe):
    with pytest.raises(ToolError, match="October, November"):
        cafe[1]["add_up"]("amount", "", "month = Nov")
    with pytest.raises(ToolError, match="The columns are"):
        cafe[1]["add_up"]("price")


def test_numbers_from_all_countries():
    from office.crew.data import number
    assert [number(t) for t in ("1,250.50", "1.250,50", "€ 12", "-3", "1,250", "4,5", "abc", "")] == [1250.5, 1250.5, 12, -3, 1250, 4.5, None, None]


def test_settings():
    session, tool = tools("setup", read_example("setup", "sshd_config"))
    assert session.lowest_verdict == 2 and len(session.warnings) == 4 and "AllowUsers" not in tool["check_settings"]()
    assert tools("setup", read_example("setup", "docker-compose.yml"))[0].lowest_verdict == 0
    session, _ = tools("setup", {"x.yml": "ports:\n  - 5432:5432\nenvironment:\n  DB_PASSWORD: hunter22secret\n#privileged: true"})
    assert len(session.warnings) == 2 and "hunter22secret" not in " ".join(session.warnings)


def test_small_letters():
    text = tools("contract", read_example("contract", "gym-trial.txt"))[1]["careful_sentences"]()
    for title in ("It renews by itself", "Notice period", "Extra costs", "Your data goes to others"):
        assert title in text


def test_cv_and_advert_are_recognized_by_what_they_say():
    first = read_example("jobs", "first-job")
    text = tools("jobs", {"a.txt": first["cv.md"], "b.txt": first["vacancy.md"]})[1]["compare_names"]()
    assert "The advert is b.txt and the CV is a.txt" in text and "Python" in text.split("Only in")[0] and "Splunk" in text.split("Only in")[1]


def test_every_total_is_ready_before_the_talk():
    from office.crew.data import all_totals
    text = next(Path("office/examples").rglob("cafe.csv")).read_text()
    totals = all_totals(text)
    assert "profit (income minus expense) where month = October: 6130" in totals and "profit (income minus expense) where month = November: -1408" in totals
    assert "amount where month = November and category = repairs: 2670" in totals
    assert all_totals("just text") == []
