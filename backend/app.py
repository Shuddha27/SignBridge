"""SignBridge FastAPI backend: REST + WebSocket live inference (127.0.0.1:8000)."""

from __future__ import annotations

import base64
import json
import logging
import os
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np
import yaml
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from signbridge.features import FeatureConfig, SlidingWindowBuffer
from signbridge.landmarks import HandLandmarkerWrapper
from signbridge.learn import score_attempt
from signbridge.model import IDLE_LABEL, ModelBundle, StabilityFilter
from signbridge.sentence import InputMode, SentenceBuilder
from signbridge.store import LocalStore
from signbridge.tts import OfflineTTSService
from tools.record import save_recorded_take

BASE_DIR = Path(__file__).resolve().parent
with open(BASE_DIR / "config.yaml", "r", encoding="utf-8") as f:
    CFG = yaml.safe_load(f)

LOG_DIR = BASE_DIR / "logs"
LOG_DIR.mkdir(exist_ok=True)
handler = RotatingFileHandler(LOG_DIR / "signbridge.log", maxBytes=1_000_000, backupCount=3)
logging.basicConfig(level=logging.INFO, handlers=[handler], format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("signbridge")

app = FastAPI(title="SignBridge API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5174", "http://localhost:5174", "http://127.0.0.1:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

store = LocalStore(BASE_DIR / CFG["paths"]["store_json"])
tts = OfflineTTSService()
sentence_builder = SentenceBuilder(mode=store.get_settings().get("input_mode", "confirm"))

VOCAB_PATH = BASE_DIR / CFG["paths"]["vocabulary_json"]
LANDMARKS_DIR = BASE_DIR / CFG["paths"]["landmarks_dir"]
REFERENCES_DIR = BASE_DIR / CFG["paths"]["references_dir"]
BUNDLE_DIR = BASE_DIR / CFG["paths"]["active_bundle_dir"]
TASK_PATH = BASE_DIR / CFG["paths"]["hand_landmarker_task"]

landmarker: Optional[HandLandmarkerWrapper] = None
bundle: Optional[ModelBundle] = None
startup_warnings: list[str] = []


def _load_vocab() -> dict[str, Any]:
    with open(VOCAB_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _create_landmarker(running_mode: str = "IMAGE", det_conf: Optional[float] = None) -> Optional[HandLandmarkerWrapper]:
    if not TASK_PATH.exists():
        return None
    rec = CFG["recognition"]
    conf = float(det_conf if det_conf is not None else store.get_settings().get("detection_confidence", rec["min_hand_detection_confidence"]))
    return HandLandmarkerWrapper(
        model_path=TASK_PATH,
        running_mode=running_mode,
        min_detection_confidence=conf,
        min_presence_confidence=conf,
        min_tracking_confidence=float(rec["min_tracking_confidence"]),
    )


def _startup() -> None:
    global landmarker, bundle
    if TASK_PATH.exists():
        landmarker = _create_landmarker("IMAGE")
    else:
        msg = f"Missing MediaPipe model: {TASK_PATH}. Run setup.sh / setup.bat."
        startup_warnings.append(msg)
        logger.warning(msg)

    if (BUNDLE_DIR / "model.pkl").exists():
        bundle = ModelBundle.load(BUNDLE_DIR)
    else:
        msg = f"No trained model bundle found at {BUNDLE_DIR}. Run collect.py and train.py."
        startup_warnings.append(msg)
        logger.warning(msg)


_startup()


def _decode_frame(image_b64: str) -> Optional[np.ndarray]:
    if "," in image_b64:
        image_b64 = image_b64.split(",", 1)[1]
    raw = base64.b64decode(image_b64)
    arr = np.frombuffer(raw, dtype=np.uint8)
    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


# --- Pydantic models ---
class SentenceAction(BaseModel):
    action: str
    word: Optional[str] = None
    index: Optional[int] = None
    mode: Optional[InputMode] = None


class SpeakRequest(BaseModel):
    text: str
    rate: Optional[int] = None
    voice_id: Optional[str] = None


class LearnEventRequest(BaseModel):
    sign_id: str
    kind: str  # "practice" | "quiz"
    score: int
    passed: bool


class RecordSaveRequest(BaseModel):
    sign_id: str
    signer_id: str = "local"
    consent_granted: bool
    frames: list[list[float]]


class HistoryCreateRequest(BaseModel):
    sentences: list[str]
    signs_used: list[str]
    entries: list[dict[str, Any]]


# --- REST endpoints ---
@app.get("/api/health")
def health() -> dict[str, Any]:
    trained_signs = [c for c in (bundle.classes if bundle else []) if c != IDLE_LABEL]
    report = (bundle.metadata.get("signer_independent_report", {}) if bundle else {})
    return {
        "status": "ok",
        "model_loaded": bundle is not None,
        "model_type": bundle.model_type if bundle else None,
        "model_version": BUNDLE_DIR.name if bundle else None,
        "landmarker_loaded": landmarker is not None,
        "tts_available": tts.available,
        "classes": bundle.classes if bundle else [],
        "trained_signs": trained_signs,
        "overall_accuracy": report.get("overall_accuracy"),
        "warnings": startup_warnings,
    }


@app.get("/api/vocabulary")
def get_vocabulary() -> dict[str, Any]:
    return _load_vocab()


@app.get("/api/sentence")
def get_sentence() -> dict[str, Any]:
    return sentence_builder.to_dict()


@app.post("/api/sentence/action")
def sentence_action(req: SentenceAction) -> dict[str, Any]:
    act = req.action
    if act == "confirm":
        sentence_builder.confirm(req.word)
    elif act == "dismiss":
        sentence_builder.dismiss_pending()
    elif act == "delete_last":
        sentence_builder.delete_last()
    elif act == "clear":
        sentence_builder.clear()
    elif act == "undo":
        sentence_builder.undo()
    elif act == "replace" and req.index is not None and req.word:
        sentence_builder.replace(req.index, req.word)
    elif act == "set_mode" and req.mode:
        sentence_builder.set_mode(req.mode)
        store.update_settings({"input_mode": req.mode})
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported sentence action: {act}")
    return sentence_builder.to_dict()


@app.get("/api/tts/voices")
def tts_voices() -> dict[str, Any]:
    return {"available": tts.available, "voices": tts.list_voices()}


@app.post("/api/tts/speak")
def tts_speak(req: SpeakRequest) -> dict[str, Any]:
    settings = store.get_settings()
    rate = req.rate or int(settings.get("speech_rate", 175))
    voice_id = req.voice_id if req.voice_id is not None else (settings.get("voice_id") or None)
    ok = tts.speak(req.text, rate=rate, voice_id=voice_id)
    return {"spoken": ok, "tts_available": tts.available}


@app.post("/api/tts/stop")
def tts_stop() -> dict[str, Any]:
    tts.stop()
    return {"stopped": True}


@app.get("/api/learn/progress")
def learn_progress() -> dict[str, Any]:
    return store.get_learn_progress()


@app.post("/api/learn/event")
def learn_event(req: LearnEventRequest) -> dict[str, Any]:
    if req.kind not in ("practice", "quiz"):
        raise HTTPException(status_code=400, detail="kind must be 'practice' or 'quiz'")
    return store.record_learn_event(req.sign_id, req.kind, req.score, req.passed)


@app.post("/api/record/save")
def record_save(req: RecordSaveRequest) -> dict[str, Any]:
    try:
        saved_path = save_recorded_take(
            sequence=np.array(req.frames, dtype=np.float32),
            sign_id=req.sign_id,
            signer_id=req.signer_id,
            consent_granted=req.consent_granted,
            landmarks_dir=LANDMARKS_DIR,
        )
        return {"saved": True, "file": saved_path.name, "shape": [30, 126]}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/history")
def list_history() -> dict[str, Any]:
    return {"sessions": store.list_history()}


@app.post("/api/history")
def create_history(req: HistoryCreateRequest) -> dict[str, Any]:
    session = store.add_history_session(req.sentences, req.signs_used, req.entries)
    return {"session": session}


@app.delete("/api/history/{session_id}")
def delete_history_item(session_id: str) -> dict[str, Any]:
    return {"deleted": store.delete_history_session(session_id)}


@app.delete("/api/history")
def clear_history() -> dict[str, Any]:
    store.clear_history()
    return {"cleared": True}


@app.get("/api/settings")
def get_settings() -> dict[str, Any]:
    return store.get_settings()


@app.patch("/api/settings")
def update_settings(patch: dict[str, Any]) -> dict[str, Any]:
    global landmarker
    updated = store.update_settings(patch)
    if "input_mode" in updated:
        sentence_builder.set_mode(updated["input_mode"])
    if "detection_confidence" in patch and TASK_PATH.exists():
        if landmarker is not None:
            landmarker.close()
        landmarker = _create_landmarker("IMAGE", float(updated["detection_confidence"]))
    return updated


@app.get("/api/data/export")
def export_data() -> dict[str, Any]:
    return store.export_all()


@app.delete("/api/data/reset")
def reset_data() -> dict[str, Any]:
    sentence_builder.clear()
    return store.reset_all()


@app.post("/api/model/retrain")
def retrain_model() -> dict[str, Any]:
    """Retrain the baseline classifier on all real local landmark .npy files and hot-reload."""
    global bundle
    from tools.train import train_and_select

    rec = CFG["recognition"]
    bundle = train_and_select(
        landmarks_dir=LANDMARKS_DIR,
        bundle_dir=BUNDLE_DIR,
        log_path=BASE_DIR / CFG["paths"]["training_log"],
        references_dir=REFERENCES_DIR,
        window_size=rec["window_size"],
        max_missing_hand_ratio=rec["max_missing_hand_ratio"],
        vocab_path=VOCAB_PATH,
    )
    report = bundle.metadata.get("signer_independent_report", {})
    return {
        "retrained": True,
        "model_type": bundle.model_type,
        "classes": len(bundle.classes),
        "samples": bundle.metadata.get("samples", 0),
        "accuracy": report.get("overall_accuracy"),
    }


# --- WebSocket live endpoints ---
@app.websocket("/ws/translate")
async def ws_translate(websocket: WebSocket) -> None:
    await websocket.accept()
    rec = CFG["recognition"]
    feat_cfg = bundle.feature_config if bundle else FeatureConfig(window_size=rec["window_size"])
    window_buf = SlidingWindowBuffer(feat_cfg)
    settings = store.get_settings()
    stability = StabilityFilter(
        confidence_threshold=float(settings.get("confidence_threshold", rec["confidence_threshold"])),
        stability_windows=int(rec["stability_windows"]),
        cooldown_seconds=float(rec["cooldown_seconds"]),
    )
    vocab_labels = {s["id"]: s["label"] for s in _load_vocab()["signs"]}

    # Try MediaPipe VIDEO mode per session for faster inter-frame tracking; fallback to IMAGE mode
    session_landmarker: Optional[HandLandmarkerWrapper] = None
    use_video_mode = False
    if TASK_PATH.exists():
        try:
            session_landmarker = _create_landmarker("VIDEO", float(settings.get("detection_confidence", rec["min_hand_detection_confidence"])))
            use_video_mode = True
        except Exception:
            session_landmarker = None
            use_video_mode = False
    last_ts_ms = 0

    try:
        while True:
            payload = await websocket.receive_json()
            if payload.get("type") == "reset":
                window_buf.clear()
                stability.reset()
                await websocket.send_json({"type": "reset_ok"})
                continue

            if "confidence_threshold" in payload:
                stability.configure(confidence_threshold=float(payload["confidence_threshold"]))

            image_b64 = payload.get("image")
            if not image_b64:
                continue

            t0 = time.perf_counter()
            if landmarker is None and session_landmarker is None:
                await websocket.send_json({
                    "status": "landmarker_missing",
                    "label": "Setup required — hand model missing. Run setup.",
                    "confidence": 0.0,
                    "top3": [],
                    "landmarks": [],
                    "buffer_fill": len(window_buf),
                    "window_size": feat_cfg.window_size,
                    "sentence": sentence_builder.to_dict(),
                    "accepted": False,
                    "latency_ms": 0.0,
                })
                continue

            bgr = _decode_frame(image_b64)
            if bgr is None:
                continue

            mirrored = bool(payload.get("mirrored", True))
            if use_video_mode and session_landmarker is not None:
                now_ms = int(time.monotonic() * 1000)
                if now_ms <= last_ts_ms:
                    now_ms = last_ts_ms + 1
                last_ts_ms = now_ms
                try:
                    det = session_landmarker.detect_video_frame(bgr, timestamp_ms=now_ms, mirrored=mirrored)
                except Exception:
                    use_video_mode = False
                    det = landmarker.detect_image(bgr, mirrored=mirrored) if landmarker else None
            else:
                det = landmarker.detect_image(bgr, mirrored=mirrored) if landmarker else None

            if det is None:
                continue

            window_buf.push(det.left_hand, det.right_hand)

            if not det.has_hands:
                await websocket.send_json({
                    "status": "no_hands",
                    "label": "No hands detected",
                    "confidence": 0.0,
                    "top3": [],
                    "landmarks": [],
                    "buffer_fill": len(window_buf),
                    "window_size": feat_cfg.window_size,
                    "sentence": sentence_builder.to_dict(),
                    "accepted": False,
                    "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                })
                continue

            feat = window_buf.get_feature_vector()
            if feat is None or bundle is None:
                await websocket.send_json({
                    "status": "buffering",
                    "label": "Listening" if bundle is not None else "Model not trained yet",
                    "confidence": 0.0,
                    "top3": [],
                    "landmarks": det.to_overlay_landmarks(),
                    "buffer_fill": len(window_buf),
                    "window_size": feat_cfg.window_size,
                    "sentence": sentence_builder.to_dict(),
                    "accepted": False,
                    "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                })
                continue

            top_id, top_conf, top3_raw = bundle.predict_with_top_k(feat, k=3)
            decision = stability.update(top_id, top_conf)
            top3 = [
                {"id": c["label"], "label": vocab_labels.get(c["label"], c["label"]), "confidence": c["confidence"]}
                for c in top3_raw
            ]

            accepted_word = None
            if decision.accepted:
                accepted_word = vocab_labels.get(decision.label, decision.label)
                sentence_builder.offer_prediction(accepted_word)

            status = "idle" if decision.is_idle else ("not_sure" if decision.is_uncertain else "recognised")
            display_label = (
                "Listening"
                if decision.is_idle
                else ("Not sure" if decision.is_uncertain else vocab_labels.get(decision.label, decision.label))
            )

            await websocket.send_json({
                "status": status,
                "label": display_label,
                "sign_id": decision.label if not (decision.is_idle or decision.is_uncertain) else None,
                "confidence": round(decision.confidence, 4),
                "streak": decision.streak,
                "top3": top3,
                "landmarks": det.to_overlay_landmarks(),
                "buffer_fill": len(window_buf),
                "window_size": feat_cfg.window_size,
                "sentence": sentence_builder.to_dict(),
                "accepted": decision.accepted,
                "accepted_word": accepted_word,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            })
    except WebSocketDisconnect:
        return
    finally:
        if session_landmarker is not None:
            session_landmarker.close()


@app.websocket("/ws/learn/{sign_id}")
async def ws_learn(websocket: WebSocket, sign_id: str) -> None:
    await websocket.accept()
    rec = CFG["recognition"]
    feat_cfg = bundle.feature_config if bundle else FeatureConfig(window_size=rec["window_size"])
    window_buf = SlidingWindowBuffer(feat_cfg)

    vocab_map = {s["id"]: s["label"] for s in _load_vocab()["signs"]}
    sign_label = vocab_map.get(sign_id, sign_id)
    ref_path = REFERENCES_DIR / f"{sign_id}.npy"
    ref_win = np.load(ref_path) if ref_path.exists() else None

    try:
        while True:
            payload = await websocket.receive_json()
            if payload.get("type") == "reset":
                window_buf.clear()
                await websocket.send_json({"type": "reset_ok"})
                continue

            image_b64 = payload.get("image")
            if not image_b64 or landmarker is None:
                continue

            bgr = _decode_frame(image_b64)
            if bgr is None:
                continue

            det = landmarker.detect_image(bgr, mirrored=bool(payload.get("mirrored", True)))
            window_buf.push(det.left_hand, det.right_hand)
            seq = window_buf.get_window_sequence()

            score_dict = None
            if seq is not None:
                model_conf = None
                if bundle is not None:
                    feat = window_buf.get_feature_vector()
                    if feat is not None:
                        _, _, top3 = bundle.predict_with_top_k(feat, k=25)
                        for c in top3:
                            if c["label"] == sign_id:
                                model_conf = c["confidence"]
                                break
                score_dict = score_attempt(seq, ref_win, sign_id, sign_label, model_conf).to_dict()

            await websocket.send_json({
                "has_hands": det.has_hands,
                "landmarks": det.to_overlay_landmarks(),
                "frames_collected": len(window_buf),
                "window_size": feat_cfg.window_size,
                "score": score_dict,
            })
    except WebSocketDisconnect:
        return


@app.websocket("/ws/record")
async def ws_record(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        while True:
            payload = await websocket.receive_json()
            image_b64 = payload.get("image")
            if not image_b64 or landmarker is None:
                continue

            bgr = _decode_frame(image_b64)
            if bgr is None:
                continue

            det = landmarker.detect_image(bgr, mirrored=bool(payload.get("mirrored", True)))
            await websocket.send_json({
                "has_hands": det.has_hands,
                "landmarks": det.to_overlay_landmarks(),
                "frame_126": det.normalised_126.tolist(),
            })
    except WebSocketDisconnect:
        return


static_dir = os.environ.get("SIGNBRIDGE_STATIC_DIR")
if static_dir and Path(static_dir).exists():
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
