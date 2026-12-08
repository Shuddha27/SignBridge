"""Local JSON store for conversation history, Learn progress, and settings."""

from __future__ import annotations

import json
import threading
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any


def _today_iso() -> str:
    return date.today().isoformat()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


DEFAULT_SETTINGS: dict[str, Any] = {
    "language": "en",
    "voice_id": "",
    "speech_rate": 175,
    "input_mode": "confirm",
    "confidence_threshold": 0.80,
    "detection_confidence": 0.35,
    "landmark_overlay": True,
    "dark_mode": False,
    "text_size": "normal",
    "camera_id": "",
}


class LocalStore:
    """Thread-safe local JSON persistence (zero cloud, zero tracking)."""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._data = self._load()

    def _default_data(self) -> dict[str, Any]:
        return {
            "settings": dict(DEFAULT_SETTINGS),
            "history": [],
            "learn": {
                "xp": 0,
                "streak": 0,
                "last_active_date": "",
                "daily_goal": 3,
                "today_date": _today_iso(),
                "today_signs": [],
                "signs": {},
            },
        }

    def _load(self) -> dict[str, Any]:
        if not self.path.exists():
            data = self._default_data()
            self._write(data)
            return data
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                loaded = json.load(f)
            base = self._default_data()
            base["settings"].update(loaded.get("settings", {}))
            base["history"] = loaded.get("history", [])
            base["learn"].update(loaded.get("learn", {}))
            return base
        except Exception:
            return self._default_data()

    def _write(self, data: dict[str, Any]) -> None:
        tmp = self.path.with_suffix(".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        tmp.replace(self.path)

    # --- Settings ---
    def get_settings(self) -> dict[str, Any]:
        with self._lock:
            return dict(self._data["settings"])

    def update_settings(self, patch: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            for k, v in patch.items():
                if k in DEFAULT_SETTINGS:
                    self._data["settings"][k] = v
            self._write(self._data)
            return dict(self._data["settings"])

    # --- History ---
    def list_history(self) -> list[dict[str, Any]]:
        with self._lock:
            return list(self._data["history"])

    def add_history_session(
        self,
        sentences: list[str],
        signs_used: list[str],
        entries: list[dict[str, Any]],
    ) -> dict[str, Any]:
        with self._lock:
            session = {
                "id": str(uuid.uuid4())[:8],
                "created_at": _now_iso(),
                "sentences": sentences,
                "signs_used": signs_used,
                "entries": entries,
            }
            self._data["history"].insert(0, session)
            self._data["history"] = self._data["history"][:200]
            self._write(self._data)
            return session

    def delete_history_session(self, session_id: str) -> bool:
        with self._lock:
            before = len(self._data["history"])
            self._data["history"] = [s for s in self._data["history"] if s.get("id") != session_id]
            changed = len(self._data["history"]) < before
            if changed:
                self._write(self._data)
            return changed

    def clear_history(self) -> None:
        with self._lock:
            self._data["history"] = []
            self._write(self._data)

    # --- Learn Progress ---
    def get_learn_progress(self) -> dict[str, Any]:
        with self._lock:
            learn = self._data["learn"]
            today = _today_iso()
            if learn.get("today_date") != today:
                learn["today_date"] = today
                learn["today_signs"] = []
                self._write(self._data)
            return json.loads(json.dumps(learn))

    def record_learn_event(
        self, sign_id: str, kind: str, score: int, passed: bool
    ) -> dict[str, Any]:
        """Record a 'practice' or 'quiz' event. Never punishes or subtracts XP/streak."""
        with self._lock:
            learn = self._data["learn"]
            today = _today_iso()
            if learn.get("today_date") != today:
                learn["today_date"] = today
                learn["today_signs"] = []

            signs = learn.setdefault("signs", {})
            entry = signs.setdefault(
                sign_id,
                {
                    "status": "not_started",
                    "practice_passes": 0,
                    "quiz_passes": 0,
                    "best_score": 0,
                    "attempts": [],
                },
            )
            entry["best_score"] = max(int(entry.get("best_score", 0)), int(score))
            entry["attempts"].insert(0, {"kind": kind, "score": int(score), "passed": bool(passed), "at": _now_iso()})
            entry["attempts"] = entry["attempts"][:20]

            if entry["status"] == "not_started":
                entry["status"] = "practising"

            if passed:
                if kind == "practice":
                    entry["practice_passes"] = int(entry.get("practice_passes", 0)) + 1
                    learn["xp"] = int(learn.get("xp", 0)) + 10
                elif kind == "quiz":
                    entry["quiz_passes"] = int(entry.get("quiz_passes", 0)) + 1
                    learn["xp"] = int(learn.get("xp", 0)) + 20

                if sign_id not in learn["today_signs"]:
                    learn["today_signs"].append(sign_id)

                last_active = learn.get("last_active_date", "")
                if last_active != today:
                    learn["streak"] = int(learn.get("streak", 0)) + 1
                    learn["last_active_date"] = today

            if entry["practice_passes"] >= 3 and entry["quiz_passes"] >= 1:
                entry["status"] = "learned"

            self._write(self._data)
            return json.loads(json.dumps(learn))

    def export_all(self) -> dict[str, Any]:
        with self._lock:
            return json.loads(json.dumps(self._data))

    def reset_all(self) -> dict[str, Any]:
        with self._lock:
            self._data = self._default_data()
            self._write(self._data)
            return json.loads(json.dumps(self._data))
