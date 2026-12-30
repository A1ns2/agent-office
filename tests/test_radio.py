"""The radio, without internet."""

import pytest
from fastapi.testclient import TestClient

from office import server
from office.meeting import calculate
from office.radio import NoRadio, Radio, is_public, read_feed

HOME = "http://localhost:8200"
FEED = """<rss><channel><item><title>Music  of 1926</title><pubDate>Fri, 02 Jan 2026 10:00:00 GMT</pubDate><enclosure url="https://example.com/a.mp3" type="audio/mpeg"/></item>
<item><title>A film</title><enclosure url="https://example.com/a.mp4" type="video/mp4"/></item><item><title>At home</title><enclosure url="http://192.168.1.1/x.mp3" type="audio/mpeg"/></item></channel></rss>"""


def test_a_feed_gives_only_sound():
    assert read_feed("Show", FEED) == [{"show": "Show", "title": "Music of 1926", "year": "2026", "url": "https://example.com/a.mp3"}]
    assert read_feed("Show", "<html>") == []


def test_a_random_episode():
    radio = Radio(lambda address: FEED)
    one = radio.random()
    assert one["title"] == "Music of 1926" and "url" not in one

    def offline(address):
        raise ValueError
    with pytest.raises(NoRadio):
        Radio(offline).random()


def test_it_never_opens_something_at_home():
    for address in ("http://example.com/a.mp3", "https://127.0.0.1/a", "https://192.168.1.1/a", "https://localhost/a", "file:///etc/passwd", "nonsense"):
        assert not is_public(address), address


def test_no_radio_is_explained(monkeypatch):
    monkeypatch.setattr(server, "radio", Radio(lambda address: "nothing"))
    client = TestClient(server.app, base_url=HOME)
    assert "internet" in client.get("/api/radio").json()["problem"]
    assert client.get("/api/radio/unknown").status_code == 404


def test_the_calculator():
    assert calculate("12 * 34.95 + 49") == "12 * 34.95 + 49 = 468.40"
    for wrong in ("__import__('os')", "9**9**9", "1/0", "2 +"):
        with pytest.raises(Exception, match="sum"):
            calculate(wrong)
