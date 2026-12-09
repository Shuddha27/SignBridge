"""INCLUDE dataset & landmark collector: .mp4/.MOV -> (30, 126) wrist-normalised .npy.

Handles INCLUDE's `<num>. <Word>` folder names (case-insensitive), extracts
recording base groups (stripping `_left_tilt` / `_right_tilt` so augmented
copies never leak across train/test), skips clips with <40% hand frames,
and builds a real `Idle` class from no-hand & rest-pose boundary frames.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Optional

import cv2
import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from signbridge.features import (  # noqa: E402
    DEFAULT_WINDOW_SIZE,
    FRAME_COORD_DIM,
    interpolate_missing_frames,
    resample_sequence,
)
from signbridge.landmarks import HandLandmarkerWrapper  # noqa: E402

VIDEO_EXTS = {".mp4", ".mov"}


def normalise_include_word(folder_name: str) -> str:
    """Strip INCLUDE numeric prefix like '48. Hello' -> 'hello'."""
    return re.sub(r"^\d+\.\s*", "", folder_name).strip().lower()


def recording_group_id(video_stem: str) -> str:
    """Strip augmentation suffixes (_left_tilt, _right_tilt) to keep copies in one split group."""
    stem = video_stem.strip()
    stem = re.sub(r"(_left_tilt|_right_tilt)$", "", stem, flags=re.IGNORECASE)
    return stem or "unknown"


def load_vocabulary_label_map(vocab_path: Path) -> dict[str, str]:
    with open(vocab_path, "r", encoding="utf-8") as f:
        vocab = json.load(f)
    return {item["label"].strip().lower(): item["id"] for item in vocab["signs"]}


def extract_clip_and_idle(
    video_path: Path,
    landmarker: HandLandmarkerWrapper,
    target_frames: int = DEFAULT_WINDOW_SIZE,
    min_hand_ratio: float = 0.40,
) -> tuple[Optional[np.ndarray], list[np.ndarray], str]:
    """Return (sign_window_or_None, idle_windows, skip_reason)."""
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return None, [], "unreadable_video"

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    frames: list[np.ndarray] = []
    mask: list[bool] = []
    frame_idx = 0

    try:
        while True:
            ok, bgr = cap.read()
            if not ok:
                break
            ts_ms = int((frame_idx / fps) * 1000)
            det = landmarker.detect_video_frame(bgr, timestamp_ms=ts_ms)
            frames.append(det.normalised_126)
            mask.append(det.has_hands)
            frame_idx += 1
    finally:
        cap.release()

    if len(frames) < 10:
        return None, [], "too_short"

    seq = np.stack(frames, axis=0)
    hand_ratio = sum(1 for m in mask if m) / len(mask)

    idle_windows: list[np.ndarray] = []
    # Real no-hand frames
    no_hand_frames = seq[[not m for m in mask]]
    if len(no_hand_frames) >= 15:
        idle_windows.append(resample_sequence(no_hand_frames, target_frames))

    # Start & end rest-pose boundary frames (first 8 and last 8 frames)
    if len(seq) >= 24:
        rest_start = resample_sequence(seq[:8], target_frames)
        rest_end = resample_sequence(seq[-8:], target_frames)
        idle_windows.extend([rest_start, rest_end])

    if hand_ratio < min_hand_ratio:
        return None, idle_windows, f"low_hand_ratio_{hand_ratio:.2f}"

    # Trim to active hand span when possible so rest frames don't dilute sign
    active_idx = [i for i, m in enumerate(mask) if m]
    start_i, end_i = active_idx[0], active_idx[-1] + 1
    active_seq = seq[start_i:end_i]
    active_mask = mask[start_i:end_i]

    filled = interpolate_missing_frames(active_seq, active_mask, max_missing_ratio=0.60)
    if filled is None:
        return None, idle_windows, "interpolation_failed"

    return resample_sequence(filled, target_frames), idle_windows, "ok"


def collect_from_include_dir(
    include_dir: Path,
    out_dir: Path,
    vocab_path: Path,
    task_path: Path,
    force: bool = False,
) -> dict[str, dict]:
    label_map = load_vocabulary_label_map(vocab_path)
    out_dir.mkdir(parents=True, exist_ok=True)
    idle_dir = out_dir / "Idle"
    idle_dir.mkdir(parents=True, exist_ok=True)

    stats: dict[str, dict] = defaultdict(lambda: {"found": 0, "kept": 0, "skipped": 0, "reasons": defaultdict(int)})
    existing_idle = sorted(idle_dir.glob("*.npy"))
    idle_count = len(existing_idle)

    video_files = sorted(
        p for p in include_dir.rglob("*") if p.is_file() and p.suffix.lower() in VIDEO_EXTS
    )
    for vpath in video_files:
        word_key = normalise_include_word(vpath.parent.name)
        if word_key not in label_map:
            continue
        sign_id = label_map[word_key]
        stats[sign_id]["found"] += 1
        grp = recording_group_id(vpath.stem)

        sign_out = out_dir / sign_id
        sign_out.mkdir(parents=True, exist_ok=True)
        dest_npy = sign_out / f"{grp}__{vpath.stem}.npy"
        if dest_npy.exists() and not force:
            stats[sign_id]["kept"] += 1
            continue

        landmarker = HandLandmarkerWrapper(task_path, running_mode="VIDEO")
        try:
            win, idle_wins, reason = extract_clip_and_idle(vpath, landmarker)
        finally:
            landmarker.close()

        for iw in idle_wins:
            if iw.shape == (DEFAULT_WINDOW_SIZE, FRAME_COORD_DIM):
                np.save(idle_dir / f"{grp}_idle_{idle_count:05d}.npy", iw)
                idle_count += 1

        if win is None:
            stats[sign_id]["skipped"] += 1
            stats[sign_id]["reasons"][reason] += 1
            continue

        np.save(dest_npy, win)
        stats[sign_id]["kept"] += 1

    stats["Idle"] = {"found": idle_count, "kept": idle_count, "skipped": 0, "reasons": {}}
    return {k: {**v, "reasons": dict(v["reasons"])} for k, v in stats.items()}


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract (30, 126) landmarks from INCLUDE videos.")
    parser.add_argument("--include-dir", type=Path, default=BACKEND_DIR / "data" / "include_cache")
    parser.add_argument("--out-dir", type=Path, default=BACKEND_DIR / "data" / "landmarks")
    parser.add_argument("--force", action="store_true", help="Re-extract even if .npy already exists")
    args = parser.parse_args()

    stats = collect_from_include_dir(
        include_dir=args.include_dir,
        out_dir=args.out_dir,
        vocab_path=BACKEND_DIR / "data" / "vocabulary.json",
        task_path=BACKEND_DIR / "models" / "hand_landmarker.task",
        force=args.force,
    )
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
