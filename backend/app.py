"""SignBridge local Flask API server (bound to 127.0.0.1 only — SEC-01)."""

from __future__ import annotations

import base64
import logging
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Optional

import cv2
import numpy as np
import yaml
from flask import Flask, jsonify, request
from flask_cors import CORS

from signbridge.classifier import ModelBundle
from signbridge.db import SignBridgeDB
from signbridge.features import FeatureConfig, SlidingWindowBuffer
from signbridge.landmarks import HandLandmarkerWrapper
from signbridge.stability import StabilityFilter
from signbridge.tts import OfflineTTSService

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "config.yaml"

with open(CONFIG_PATH, "r", encoding="utf-8") as f:
    CFG = yaml.safe_load(f)

# Rotating log without PII or video frames (FR-SYS-02)
LOG_DIR = BASE_DIR / "logs"
LOG_DIR.mkdir(exist_ok=True)
handler = RotatingFileHandler(LOG_DIR / "signbridge.log", maxBytes=1_000_000, backupCount=3)
logging.basicConfig(level=logging.INFO, handlers=[handler], format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("signbridge")

app = Flask(__name__)
CORS(app, origins=["http://127.0.0.1:5174", "http://localhost:5174"])

db = SignBridgeDB(BASE_DIR / CFG["paths"]["database"])
tts = OfflineTTSService()

bundle: Optional[ModelBundle] = None
landmarker: Optional[HandLandmarkerWrapper] = None
window_buffer: Optional[SlidingWindowBuffer] = None
stability: Optional[StabilityFilter] = None


def startup_self_check() -> list[str]:
    """Verify model files, bundle, and DB at startup (FR-SYS-04)."""
    global bundle, landmarker, window_buffer, stability
    warnings: list[str] = []

    rec_cfg = CFG["recognition"]
    stability = StabilityFilter(
        confidence_threshold=rec_cfg["confidence_threshold"],
        stability_windows=rec_cfg["stability_windows"],
        cooldown_seconds=rec_cfg["cooldown_seconds"],
    )

    task_path = BASE_DIR / CFG["paths"]["hand_landmarker_task"]
    if task_path.exists():
        landmarker = HandLandmarkerWrapper(
            model_path=task_path,
            running_mode="LIVE_STREAM",
            min_detection_confidence=rec_cfg["min_hand_detection_confidence"],
            min_tracking_confidence=rec_cfg["min_tracking_confidence"],
        )
    else:
        warnings.append(f"Missing MediaPipe model: {task_path}")

    bundle_dir = BASE_DIR / CFG["paths"]["active_bundle_dir"]
    if (bundle_dir / "model.pkl").exists():
        bundle = ModelBundle.load(bundle_dir)
        window_buffer = SlidingWindowBuffer(bundle.feature_config)
    else:
        window_buffer = SlidingWindowBuffer(FeatureConfig(window_size=rec_cfg["window_size"]))
        warnings.append(f"No trained model bundle found at {bundle_dir}; run tools/train.py first.")

    for w in warnings:
        logger.warning(w)
    return warnings


startup_warnings = startup_self_check()


@app.errorhandler(Exception)
def handle_exception(err):
    """Handle runtime errors gracefully without exposing stack traces (FR-SYS-01)."""
    logger.error("Unhandled error: %s", type(err).__name__)
    return jsonify({"error": "An internal error occurred. Check local logs for details."}), 500


@app.get("/api/health")
def health():
    return jsonify({
        "status": "ok",
        "model_loaded": bundle is not None,
        "landmarker_loaded": landmarker is not None,
        "model_version": bundle.version if bundle else "none",
        "vocab_size": len(bundle.label_map) if bundle else 25,
        "tts_available": tts.available,
        "warnings": startup_warnings,
    })


@app.post("/api/frame")
def process_frame():
    if landmarker is None or bundle is None or window_buffer is None or stability is None:
        return jsonify({
            "label": "Idle",
            "confidence": 0.0,
            "top3": [],
            "accepted": False,
            "idle": True,
            "notice": "Model or hand_landmarker.task not loaded yet.",
        })

    payload = request.get_json(silent=True) or {}
    frame_b64 = payload.get("frame", "")
    if "," in frame_b64:
        frame_b64 = frame_b64.split(",", 1)[1]
    if not frame_b64:
        return jsonify({"error": "Missing frame payload"}), 400

    raw = base64.b64decode(frame_b64)
    arr = np.frombuffer(raw, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        return jsonify({"error": "Invalid image frame"}), 400

    det = landmarker.detect_live_async(bgr)
    if det is None or not det.has_hands:
        window_buffer.push(None, None)
        return jsonify({"label": "Idle", "confidence": 0.0, "top3": [], "accepted": False, "idle": True})

    window_buffer.push(det.left_hand, det.right_hand)
    vec = window_buffer.get_feature_vector()
    if vec is None:
        return jsonify({"label": "Idle", "confidence": 0.0, "top3": [], "accepted": False, "idle": True})

    top_label, top_conf, top3 = bundle.predict_top_k(vec, k=3)
    decision = stability.update(top_label, top_conf)
    return jsonify({
        "label": decision.label,
        "confidence": decision.confidence,
        "top3": top3,
        "accepted": decision.accepted,
        "idle": decision.is_idle,
    })


@app.post("/api/speak")
def api_speak():
    payload = request.get_json(silent=True) or {}
    text = str(payload.get("text", "")).strip()
    if not text:
        return jsonify({"error": "Empty text"}), 400
    started = tts.speak(text)
    return jsonify({"spoken": started})


@app.post("/api/stop")
def api_stop():
    tts.stop()
    return jsonify({"stopped": True})


@app.post("/api/feedback")
def api_feedback():
    payload = request.get_json(silent=True) or {}
    db.add_feedback(
        predicted_label=str(payload.get("predictedLabel", "")),
        corrected_label=str(payload.get("correctedLabel", "")),
        confidence=float(payload.get("confidence", 0.0)),
        model_version=bundle.version if bundle else "none",
    )
    return jsonify({"saved": True})


@app.post("/api/sample")
def api_sample():
    """Store opt-in landmark-only sequence in quarantine (FR-FBK-03, FR-FBK-05)."""
    payload = request.get_json(silent=True) or {}
    if not payload.get("consent"):
        return jsonify({"error": "Explicit opt-in consent required"}), 403

    label = str(payload.get("label", "")).strip()
    signer_code = str(payload.get("signerCode", "ANON")).strip()
    seq = payload.get("landmarks")
    if not label or not seq:
        return jsonify({"error": "Missing label or landmarks"}), 400

    qdir = BASE_DIR / CFG["paths"]["quarantine_dir"]
    qdir.mkdir(parents=True, exist_ok=True)
    sample_id = f"{label}_{signer_code}_{int(time.time() * 1000)}"
    out_path = qdir / f"{sample_id}.npy"
    np.save(out_path, np.asarray(seq, dtype=np.float32))
    db.add_quarantined_sample(sample_id, label, signer_code, str(out_path))
    return jsonify({"quarantined": True, "sample_id": sample_id})


@app.route("/api/settings", methods=["GET", "POST"])
def api_settings():
    if request.method == "GET":
        return jsonify(db.get_settings())
    payload = request.get_json(silent=True) or {}
    db.set_settings(payload)
    return jsonify({"saved": True})


@app.post("/api/data/export")
def api_export():
    return jsonify(db.export_all())


@app.delete("/api/data")
def api_delete():
    db.delete_user_data()
    return jsonify({"deleted": True})


if __name__ == "__main__":
    host = CFG["server"]["host"]
    port = int(CFG["server"]["port"])
    logger.info("Starting SignBridge Flask server on %s:%s", host, port)
    app.run(host=host, port=port, debug=False)
