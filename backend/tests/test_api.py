"""FastAPI endpoint tests using TestClient."""

import numpy as np
from fastapi.testclient import TestClient

from app import app

client = TestClient(app)


def test_health_and_vocabulary():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    v = client.get("/api/vocabulary")
    assert v.status_code == 200
    signs = v.json()["signs"]
    assert len(signs) == 25
    assert sum(1 for s in signs if s["phase"] == 1) == 12


def test_sentence_and_learn_endpoints():
    r = client.post("/api/sentence/action", json={"action": "confirm", "word": "Hello"})
    assert r.status_code == 200
    assert "Hello" in r.json()["words"]

    r2 = client.post("/api/sentence/action", json={"action": "clear"})
    assert r2.status_code == 200
    assert r2.json()["words"] == []

    lp = client.post("/api/learn/event", json={"sign_id": "hello", "kind": "practice", "score": 88, "passed": True})
    assert lp.status_code == 200
    assert lp.json()["xp"] >= 10


def test_record_requires_consent():
    frames = np.zeros((30, 126), dtype=np.float32).tolist()
    r = client.post("/api/record/save", json={
        "sign_id": "hello",
        "signer_id": "test",
        "consent_granted": False,
        "frames": frames,
    })
    assert r.status_code == 403
