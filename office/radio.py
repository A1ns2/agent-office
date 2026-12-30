"""The radio plays a random episode of a music podcast, with records from the 1920s to the 1940s.

The game may only talk to this server, so the server passes the sound on. It only opens addresses that stand
in the feeds below, and never one on your own network.
"""

import ipaddress
import random
import re
import secrets
import socket
import time
from collections import OrderedDict
from collections.abc import AsyncIterator
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree

import httpx

SHOWS = {
    "Music From 100 Years Ago": "https://rss.libsyn.com/shows/23394/destinations/33022.xml",
    "At the Jazz Band Ball": "https://media.rss.com/at-the-jazz-band-ball/feed.xml",
}
FRESH, BIGGEST, HOPS, KEEP = 6 * 3600, 6_000_000, 6, 30


class NoRadio(Exception):
    """There is nothing to hear."""


def is_public(address: str) -> bool:
    """https, and a computer on the internet instead of one at home."""
    try:
        parts = urlsplit(address)
        if parts.scheme != "https" or not parts.hostname:
            return False
        return all(ipaddress.ip_address(info[4][0]).is_global for info in socket.getaddrinfo(parts.hostname, parts.port or 443, type=socket.SOCK_STREAM))
    except (OSError, ValueError):
        return False


def read_feed(show: str, text: str) -> list[dict]:
    try:
        items = ElementTree.fromstring(text).iter("item")
    except ElementTree.ParseError:
        return []
    found = []
    for item in items:
        sound, title = item.find("enclosure"), re.sub(r"\s+", " ", item.findtext("title") or "").strip()
        if sound is None or not title or not (sound.get("type") or "audio/mpeg").startswith("audio/") or not (sound.get("url") or "").startswith("https://"):
            continue
        try:
            year = str(parsedate_to_datetime(item.findtext("pubDate") or "").year)
        except (ValueError, TypeError):
            year = ""
        found.append({"show": show, "title": title[:140], "year": year, "url": sound.get("url")})
    return found


class Radio:
    def __init__(self, get=None):
        self._get = get or self._download
        self._shows: dict[str, tuple[float, list[dict]]] = {}
        self._playing: OrderedDict[str, dict] = OrderedDict()

    @staticmethod
    def _download(address: str) -> str:
        with httpx.stream("GET", address, timeout=12, follow_redirects=True) as answer:
            answer.raise_for_status()
            data = b""
            for part in answer.iter_bytes():
                data += part
                if len(data) > BIGGEST:
                    raise ValueError("too big")
            return data.decode("utf-8", "replace")

    def _episodes(self, show: str) -> list[dict]:
        when, known = self._shows.get(show, (0.0, []))
        if not known or time.monotonic() - when > FRESH:
            try:
                known = read_feed(show, self._get(SHOWS[show])) or known
                self._shows[show] = (time.monotonic(), known)
            except (httpx.HTTPError, ValueError):
                pass  # an old list is better than none
        return known

    def random(self) -> dict:
        """Any episode of any show. Without internet there is none."""
        for show in random.sample(list(SHOWS), len(SHOWS)):
            if episodes := self._episodes(show):
                one, key = random.choice(episodes), secrets.token_urlsafe(9)
                self._playing[key] = one
                while len(self._playing) > KEEP:
                    self._playing.popitem(last=False)
                return {"id": key, "show": one["show"], "title": one["title"], "year": one["year"]}
        raise NoRadio("The radio hears nothing. Is this computer connected to the internet?")

    async def open(self, key: str, part: str = "") -> tuple[int, dict[str, str], AsyncIterator[bytes]]:
        """The sound itself. part: which bytes the browser wants. Returns the status, headers, and the bytes."""
        if key not in self._playing:
            raise NoRadio("That episode is over.")
        address, client = self._playing[key]["url"], httpx.AsyncClient(timeout=httpx.Timeout(20, read=60))
        try:
            for _ in range(HOPS):
                if not is_public(address):
                    break
                headers = {"Range": part} if re.fullmatch(r"bytes=\d*-\d*", part) else {}
                answer = await client.send(client.build_request("GET", address, headers=headers), stream=True)
                if answer.is_redirect and answer.headers.get("location"):
                    address = urljoin(address, answer.headers["location"])
                    await answer.aclose()
                    continue
                if answer.status_code not in (200, 206) or not answer.headers.get("content-type", "audio/mpeg").startswith(("audio/", "application/octet-stream", "binary/")):
                    await answer.aclose()
                    break

                async def sound():
                    try:
                        async for piece in answer.aiter_raw():
                            yield piece
                    except httpx.HTTPError:
                        pass  # the browser asks again for what is missing
                    finally:
                        await answer.aclose()
                        await client.aclose()

                keep = {name: answer.headers[name] for name in ("content-length", "content-range", "accept-ranges") if name in answer.headers}
                return answer.status_code, keep | {"content-type": "audio/mpeg"}, sound()
        except httpx.HTTPError:
            pass
        await client.aclose()
        raise NoRadio("This episode does not play. Try another one.")
