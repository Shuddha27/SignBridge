"""SQLite local storage layer matching SRS Section 5.3."""

from __future__ import annotations

import json
import sqlite3
import time
from pathlib import Path
from typing import Any, Dict, List


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS signs (
    sign_id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    media_path TEXT,
    sign_type TEXT,
    hands INTEGER,
    isl_validated INTEGER DEFAULT 0,
    validated_by TEXT,
    source TEXT
);

CREATE TABLE IF NOT EXISTS progress (
    sign_id TEXT PRIMARY KEY,
    attempts INTEGER DEFAULT 0,
    successes INTEGER DEFAULT 0,
    last_attempt_ts INTEGER
);

CREATE TABLE IF NOT EXISTS feedback (
    feedback_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    session_id TEXT,
    predicted_label TEXT NOT NULL,
    corrected_label TEXT NOT NULL,
    confidence REAL,
    model_version TEXT
);

CREATE TABLE IF NOT EXISTS samples (
    sample_id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    signer_code TEXT NOT NULL,
    file_path TEXT NOT NULL,
    consent_ts INTEGER NOT NULL,
    status TEXT DEFAULT 'quarantined'
);

CREATE TABLE IF NOT EXISTS sentences (
    sentence_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    session_id TEXT,
    raw_gloss TEXT NOT NULL,
    display_text TEXT NOT NULL,
    spoken INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS messages (
    message_id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    session_id TEXT,
    sender TEXT NOT NULL,
    text TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS model_registry (
    model_version TEXT PRIMARY KEY,
    created_ts INTEGER NOT NULL,
    vocab_size INTEGER NOT NULL,
    metrics_json TEXT,
    active INTEGER DEFAULT 0
);
"""


class SignBridgeDB:
    """Thread-safe SQLite wrapper with transactional writes."""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(SCHEMA_SQL)

    def add_feedback(
        self,
        predicted_label: str,
        corrected_label: str,
        confidence: float,
        model_version: str,
        session_id: str = "default",
    ) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO feedback (ts, session_id, predicted_label, corrected_label, confidence, model_version)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (int(time.time()), session_id, predicted_label, corrected_label, confidence, model_version),
            )

    def add_quarantined_sample(
        self, sample_id: str, label: str, signer_code: str, file_path: str
    ) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO samples (sample_id, label, signer_code, file_path, consent_ts, status)
                VALUES (?, ?, ?, ?, ?, 'quarantined')
                """,
                (sample_id, label, signer_code, file_path, int(time.time())),
            )

    def get_settings(self) -> Dict[str, Any]:
        with self._connect() as conn:
            rows = conn.execute("SELECT key, value FROM settings").fetchall()
            return {r["key"]: json.loads(r["value"]) for r in rows}

    def set_settings(self, data: Dict[str, Any]) -> None:
        with self._connect() as conn:
            for k, v in data.items():
                conn.execute(
                    "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
                    (k, json.dumps(v)),
                )

    def export_all(self) -> Dict[str, List[dict]]:
        tables = ["progress", "feedback", "samples", "sentences", "messages"]
        out: Dict[str, List[dict]] = {}
        with self._connect() as conn:
            for t in tables:
                rows = conn.execute(f"SELECT * FROM {t}").fetchall()
                out[t] = [dict(r) for r in rows]
        return out

    def delete_user_data(self) -> None:
        with self._connect() as conn:
            for t in ["progress", "feedback", "samples", "sentences", "messages"]:
                conn.execute(f"DELETE FROM {t}")
