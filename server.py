#!/usr/bin/env python3
"""Paikallinen sivu ja BoardGameGeek-haku.

Selaimesta ei voi kutsua BoardGameGeekin rajapintaa suoraan (CORS ja
kirjautumisvaatimus). Tämä palvelin hakee tiedot palvelimelta ja tarjoilee sivun.
"""

from __future__ import annotations

import json
import re
import html
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
USER_AGENT = "Lautapelikokoelma/1.0 (henkilokohtainen kokoelma)"
SEARCH_LIMIT = 8


def fetch_json(url: str, timeout: float = 20) -> dict | list:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        content_type = response.headers.get("Content-Type", "")
        if "json" not in content_type:
            raise ValueError(f"Odottamaton vastaus ({content_type or 'tuntematon'})")
        return json.load(response)


def as_int(value) -> int | None:
    try:
        number = int(float(value))
    except (TypeError, ValueError):
        return None
    return number if number > 0 else None


def as_year(value) -> int | None:
    try:
        number = int(float(value))
    except (TypeError, ValueError):
        return None
    return None if number == 0 else number


def as_float(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number <= 0:
        return None
    return round(number, 2)


def plain_text(value: str | None, limit: int = 420) -> str:
    if not value:
        return ""
    text = re.sub(r"<br\s*/?>", " ", value, flags=re.I)
    text = re.sub(r"</p>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= limit:
        return text
    clipped = text[: limit - 1].rsplit(" ", 1)[0]
    return f"{clipped}…"


def link_names(links: dict | None, key: str, limit: int) -> list[str]:
    names = []
    for row in (links or {}).get(key) or []:
        name = (row or {}).get("name")
        if not name:
            continue
        names.append(name)
        if len(names) >= limit:
            break
    return names


def pick_thumb(urls) -> str | None:
    if isinstance(urls, str):
        urls = [urls]
    urls = [url for url in (urls or []) if isinstance(url, str) and url.startswith("http")]
    if not urls:
        return None
    for marker in ("__micro", "__small", "fit-in/200", "fit-in/246"):
        for url in urls:
            if marker in url:
                return url
    return urls[0]


def search_boardgamegeek(query: str) -> list[dict]:
    url = "https://boardgamegeek.com/search/boardgame?" + urllib.parse.urlencode(
        {"q": query, "showcount": SEARCH_LIMIT}
    )
    data = fetch_json(url, timeout=12)
    results = []
    for item in data.get("items") or []:
        if item.get("subtype") not in (None, "boardgame"):
            continue
        game_id = item.get("objectid") or item.get("id")
        name = item.get("ordtitle") or item.get("name")
        if not game_id or not name:
            continue
        results.append(
            {
                "id": str(game_id),
                "name": name,
                "year": as_year(item.get("yearpublished")),
                "image": None,
            }
        )
        if len(results) >= SEARCH_LIMIT:
            break
    return results


def search_fallback(query: str) -> list[dict]:
    """Nimihaku BGG-aineistosta, jos BoardGameGeekin oma haku ei vastaa."""
    url = "https://recommend.games/api/games/?" + urllib.parse.urlencode(
        {"search": query, "limit": SEARCH_LIMIT}
    )
    data = fetch_json(url)
    results = []
    for item in data.get("results") or []:
        game_id = item.get("bgg_id")
        name = item.get("name")
        if not game_id or not name:
            continue
        results.append(
            {
                "id": str(game_id),
                "name": name,
                "year": as_year(item.get("year")),
                "image": pick_thumb(item.get("image_url")),
            }
        )
    return results


def search_games(query: str) -> list[dict]:
    try:
        return search_boardgamegeek(query)
    except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError, KeyError):
        return search_fallback(query)


def boardgame_rank(rankinfo) -> int | None:
    for row in rankinfo or []:
        if row.get("rankobjecttype") == "subtype" and row.get("browsesubtype") == "boardgame":
            return as_int(row.get("rank"))
    return None


def game_details(game_id: str) -> dict:
    thing_url = (
        "https://api.geekdo.com/api/geekitems?"
        + urllib.parse.urlencode({"objectid": game_id, "objecttype": "thing"})
    )
    stats_url = (
        "https://api.geekdo.com/api/dynamicinfo?"
        + urllib.parse.urlencode({"objectid": game_id, "objecttype": "thing"})
    )
    with ThreadPoolExecutor(max_workers=2) as pool:
        thing_future = pool.submit(fetch_json, thing_url)
        stats_future = pool.submit(fetch_json, stats_url)
        thing = thing_future.result()
        try:
            stats_payload = stats_future.result()
        except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError):
            stats_payload = {}

    item = thing.get("item") or {}
    if str(item.get("objectid") or "") != game_id or not item.get("name"):
        raise LookupError("Peliä ei löytynyt BoardGameGeekistä")

    stats_item = (stats_payload or {}).get("item") or {}
    stats = stats_item.get("stats") or {}
    images = item.get("images") or {}
    image = item.get("imageurl@2x") or item.get("imageurl") or images.get("original")
    links = item.get("links") or {}

    return {
        "id": game_id,
        "name": item.get("name"),
        "year": as_year(item.get("yearpublished")),
        "image": image,
        "thumbnail": images.get("thumb") or images.get("square") or pick_thumb(image),
        "description": plain_text(item.get("description") or item.get("short_description")),
        "minPlayers": as_int(item.get("minplayers")),
        "maxPlayers": as_int(item.get("maxplayers")),
        "minPlaytime": as_int(item.get("minplaytime")),
        "maxPlaytime": as_int(item.get("maxplaytime")),
        "minAge": as_int(item.get("minage")),
        "rating": as_float(stats.get("average")),
        "weight": as_float(stats.get("avgweight")),
        "rank": boardgame_rank(stats_item.get("rankinfo")),
        "usersRated": as_int(stats.get("usersrated")),
        "designers": link_names(links, "boardgamedesigner", 3),
        "categories": link_names(links, "boardgamecategory", 5),
        "url": item.get("canonical_link")
        or f"https://boardgamegeek.com/boardgame/{game_id}",
    }


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/search":
            self.handle_search(parsed)
            return
        if parsed.path.startswith("/api/game/"):
            self.handle_game(parsed.path.removeprefix("/api/game/").strip("/"))
            return
        if parsed.path.startswith("/api/"):
            self.send_json(404, {"error": "Tuntematon pyyntö"})
            return
        super().do_GET()

    def handle_search(self, parsed):
        params = urllib.parse.parse_qs(parsed.query)
        query = (params.get("q") or [""])[0].strip()
        if len(query) < 2:
            self.send_json(200, [])
            return
        if len(query) > 80:
            self.send_json(400, {"error": "Hakusana on liian pitkä"})
            return
        try:
            self.send_json(200, search_games(query))
        except Exception as error:
            print(f"Haku epäonnistui: {error}")
            self.send_json(502, {"error": "Haku BoardGameGeekiin epäonnistui"})

    def handle_game(self, game_id: str):
        if not re.fullmatch(r"\d{1,10}", game_id):
            self.send_json(400, {"error": "Virheellinen pelin tunniste"})
            return
        try:
            self.send_json(200, game_details(game_id))
        except LookupError as error:
            self.send_json(404, {"error": str(error)})
        except Exception as error:
            print(f"Pelin {game_id} haku epäonnistui: {error}")
            self.send_json(502, {"error": "Pelin tietojen haku BoardGameGeekistä epäonnistui"})

    def send_json(self, status: int, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        if args and str(args[0]).startswith("GET /api/"):
            super().log_message(format, *args)


def main():
    server = None
    for port in range(8080, 8090):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    if server is None:
        raise SystemExit("Portit 8080–8089 ovat varattuja.")
    print(f"Lautapelikokoelma: http://127.0.0.1:{server.server_address[1]}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSuljetaan.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
