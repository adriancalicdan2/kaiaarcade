#!/usr/bin/env python3
"""Serve KAIA Arcade and keep one shared scoreboard for the local network.

Run from the project folder:
    python3 arcade/server.py

Open the Network URL printed by the server on every phone, tablet, and
computer that should share the same play counts and high scores.
"""

import json
import os
import socket
import sys
import threading
import time
import unicodedata
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse


PORT = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("KAIA_PORT", "8891"))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATS_FILE = os.environ.get("KAIA_STATS_FILE", os.path.join(ROOT, "arcade", "live-stats.json"))
MAX_BODY_BYTES = 1_000_000
_LOCK = threading.Lock()
_SCORE_TYPES = {"star-hop": "time"}
_HIDDEN_PLAYERS = {"", "Guest", "Saved on device"}


def _empty_stats():
    return {"version": 2, "devices": {}}


def _clean_text(value, limit=64):
    if not isinstance(value, str):
        return ""
    return " ".join(value.split())[:limit]


def _name_identity(value):
    return unicodedata.normalize("NFKC", _clean_text(value, 24)).lower()


_HIDDEN_PLAYER_IDENTITIES = {
    _name_identity(value) for value in _HIDDEN_PLAYERS if value
}


class NameInUseError(ValueError):
    pass


def _positive_int(value):
    if isinstance(value, bool):
        return 0
    if isinstance(value, (int, float)):
        return max(0, min(int(value), 1_000_000_000))
    return 0


def _score(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return value if value > 0 else None


def _is_better(game_id, candidate, current):
    if candidate is None:
        return False
    if current is None:
        return True
    if _SCORE_TYPES.get(game_id) == "time":
        return candidate < current
    return candidate > current


def _clean_game_report(value):
    """Return a bounded, serialisable per-device game snapshot."""
    if not isinstance(value, dict):
        return {"plays": 0, "players": {}}

    players = {}
    source_players = value.get("players", {})
    if isinstance(source_players, dict):
        for raw_name, raw_record in list(source_players.items())[:100]:
            name = _clean_text(raw_name, 24)
            if not name or not isinstance(raw_record, dict):
                continue
            players[name] = {
                "plays": _positive_int(raw_record.get("plays")),
                "best": _score(raw_record.get("best")),
                "lastPlayed": _positive_int(raw_record.get("lastPlayed")),
            }

    return {
        "plays": max(_positive_int(value.get("plays")), sum(p["plays"] for p in players.values())),
        "players": players,
    }


def _normalise_stats(raw):
    """Accept the older aggregate file once, then use device snapshots.

    A device replaces only its own snapshot and keeps all names it has used,
    so repeated syncs remain idempotent and names stay tied to one device.
    """
    data = _empty_stats()
    if not isinstance(raw, dict):
        return data

    raw_devices = raw.get("devices", {})
    if isinstance(raw_devices, dict):
        for raw_id, raw_device in raw_devices.items():
            device_id = _clean_text(raw_id, 64)
            if not device_id or not isinstance(raw_device, dict):
                continue
            source_games = raw_device.get("games", {})
            games = {}
            if isinstance(source_games, dict):
                for game_id, report in list(source_games.items())[:100]:
                    gid = _clean_text(game_id, 64)
                    if gid:
                        games[gid] = _clean_game_report(report)
            names = raw_device.get("names", [])
            if not isinstance(names, list):
                names = []
            names = [_clean_text(name, 24) for name in names]
            names.extend(
                name
                for game in games.values()
                for name in game["players"]
            )
            player = _clean_text(raw_device.get("player"), 24)
            if player:
                names.append(player)
            data["devices"][device_id] = {
                "player": player,
                "lastSeen": _positive_int(raw_device.get("lastSeen")),
                "games": games,
                "names": list(dict.fromkeys(name for name in names if name)),
            }

    # The first incomplete version stored a top-level aggregate. Preserve it
    # as a read-only imported snapshot, so upgrading does not erase records.
    legacy_games = raw.get("games", {})
    if isinstance(legacy_games, dict) and legacy_games and "IMPORTED-LEGACY" not in data["devices"]:
        data["devices"]["IMPORTED-LEGACY"] = {
            "player": "",
            "lastSeen": 0,
            "games": {
                _clean_text(game_id, 64): _clean_game_report(report)
                for game_id, report in list(legacy_games.items())[:100]
                if _clean_text(game_id, 64)
            },
            "names": list(dict.fromkeys(
                name
                for game in legacy_games.values()
                if isinstance(game, dict)
                for name in game.get("players", {})
                if _clean_text(name, 24)
            )),
        }
    return data


def _read_stats():
    if os.path.exists(STATS_FILE):
        try:
            with open(STATS_FILE, "r", encoding="utf-8") as file:
                return _normalise_stats(json.load(file))
        except (OSError, ValueError, TypeError):
            pass
    return _empty_stats()


def _write_stats(data):
    temp_path = STATS_FILE + ".tmp"
    with open(temp_path, "w", encoding="utf-8") as file:
        json.dump(data, file, ensure_ascii=False, separators=(",", ":"))
    os.replace(temp_path, STATS_FILE)


def claim_player_name(stats, device_id, name):
    """Reserve a player name for one device and persist its current assignment."""
    clean_name = _clean_text(name, 24)
    identity = _name_identity(clean_name)
    if not identity:
        raise ValueError("A player name is required")
    if identity in {_name_identity(value) for value in _HIDDEN_PLAYERS if value}:
        raise ValueError("That name is reserved")

    for owner_id, device in stats["devices"].items():
        if owner_id == device_id:
            continue
        names = list(device.get("names", []))
        names.append(device.get("player", ""))
        for game in device.get("games", {}).values():
            names.extend(game.get("players", {}).keys())
        if any(_name_identity(existing) == identity for existing in names if existing):
            raise NameInUseError("That name is already in use on another device")

    device = stats["devices"].setdefault(device_id, {
        "player": "",
        "lastSeen": 0,
        "games": {},
        "names": [],
    })
    device["player"] = clean_name
    device["lastSeen"] = int(time.time())
    names = device.setdefault("names", [])
    if not any(_name_identity(existing) == identity for existing in names):
        names.append(clean_name)
    return stats


def merge_device(stats, payload):
    """Replace one device's full report, leaving other devices untouched."""
    device_id = _clean_text(payload.get("deviceId"), 64) if isinstance(payload, dict) else ""
    if not device_id:
        raise ValueError("A device ID is required")
    player = _clean_text(payload.get("currentPlayer"), 24)
    if player:
        claim_player_name(stats, device_id, player)

    source_games = payload.get("games", {})
    games = {}
    if isinstance(source_games, dict):
        for game_id, report in list(source_games.items())[:100]:
            gid = _clean_text(game_id, 64)
            if gid:
                games[gid] = _clean_game_report(report)

    previous = stats["devices"].get(device_id, {})
    names = list(previous.get("names", []))
    if player and not any(_name_identity(existing) == _name_identity(player) for existing in names):
        names.append(player)
    for game in games.values():
        for name in game["players"]:
            if not any(_name_identity(existing) == _name_identity(name) for existing in names):
                names.append(name)
    stats["devices"][device_id] = {
        "player": player,
        "lastSeen": int(time.time()),
        "games": games,
        "names": names,
    }
    return stats


def build_response(stats):
    """Aggregate current device snapshots into the small public API shape."""
    aggregate = {}
    player_names = set()
    total_plays = 0
    device_count = 0

    for device_id, device in stats.get("devices", {}).items():
        imported = device_id == "IMPORTED-LEGACY"
        if not imported:
            device_count += 1
            player = _clean_text(device.get("player"), 24)
            if player and _name_identity(player) not in _HIDDEN_PLAYER_IDENTITIES:
                player_names.add(_name_identity(player))
        for game_id, report in device.get("games", {}).items():
            entry = aggregate.setdefault(game_id, {
                "plays": 0,
                "players": {},
                "highScore": None,
                "holder": "",
            })
            entry["plays"] += _positive_int(report.get("plays"))
            for raw_name, record in report.get("players", {}).items():
                name = _clean_text(raw_name, 24)
                if not name:
                    continue
                existing = entry["players"].setdefault(name, {
                    "plays": 0,
                    "best": None,
                    "lastPlayed": 0,
                })
                existing["plays"] += _positive_int(record.get("plays"))
                candidate = _score(record.get("best"))
                if _is_better(game_id, candidate, existing["best"]):
                    existing["best"] = candidate
                existing["lastPlayed"] = max(existing["lastPlayed"], _positive_int(record.get("lastPlayed")))

    games = {}
    for game_id, entry in aggregate.items():
        visible_players = set()
        for name, record in entry["players"].items():
            identity = _name_identity(name)
            if identity not in _HIDDEN_PLAYER_IDENTITIES:
                visible_players.add(identity)
                player_names.add(identity)
            if _is_better(game_id, record["best"], entry["highScore"]):
                entry["highScore"] = record["best"]
                entry["holder"] = name
        total_plays += entry["plays"]
        games[game_id] = {
            "plays": entry["plays"],
            "uniquePlayers": len(visible_players),
            "highScore": entry["highScore"],
            "holder": entry["holder"],
            "players": entry["players"],
        }

    return {
        "totalPlayers": len(player_names),
        "totalPlays": total_plays,
        "totalDevices": device_count,
        "games": games,
    }


class ArcadeHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/stats":
            with _LOCK:
                response = build_response(_read_stats())
            self._json(response)
            return
        if path.startswith("/api/stats/game/"):
            game_id = path.rsplit("/", 1)[-1]
            with _LOCK:
                response = build_response(_read_stats())
            self._json(response["games"].get(game_id, {
                "plays": 0, "uniquePlayers": 0, "highScore": None, "holder": "", "players": {},
            }))
            return
        super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path not in {"/api/stats/sync", "/api/stats/name"}:
            self._json({"error": "Not found"}, 404)
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY_BYTES:
            self._json({"error": "Invalid request body"}, 400)
            return
        try:
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError
        except (ValueError, TypeError, json.JSONDecodeError):
            self._json({"error": "Invalid JSON"}, 400)
            return
        try:
            with _LOCK:
                stats = _read_stats()
                if path == "/api/stats/name":
                    device_id = _clean_text(payload.get("deviceId"), 64)
                    if not device_id:
                        raise ValueError("A device ID is required")
                    claim_player_name(stats, device_id, payload.get("name"))
                else:
                    merge_device(stats, payload)
                _write_stats(stats)
                response = build_response(stats)
        except NameInUseError as error:
            self._json({"error": str(error)}, 409)
            return
        except ValueError as error:
            self._json({"error": str(error)}, 400)
            return
        self._json(response)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _json(self, value, status=200):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def log_message(self, format_string, *args):
        if any("/api/" in str(value) for value in args):
            super().log_message(format_string, *args)


def _network_address():
    """Find the LAN-facing address without relying on hostname resolution."""
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(("8.8.8.8", 80))
        return probe.getsockname()[0]
    except OSError:
        return "localhost"
    finally:
        probe.close()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), ArcadeHandler)
    address = _network_address()
    print("\n  KAIA Arcade server")
    print("  " + "─" * 34)
    print(f"  This computer: http://localhost:{PORT}")
    print(f"  Share this URL: http://{address}:{PORT}")
    print("  Keep this terminal open while players are connected.\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Server stopped.")
    finally:
        server.server_close()
