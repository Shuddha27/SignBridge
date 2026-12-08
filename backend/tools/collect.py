"""INCLUDE dataset bootstrap: filter metadata -> MediaPipe landmarks -> (30, 126) .npy.

Downloads only the selected category ZIPs or processes a local INCLUDE folder,
extracts 21x3 landmarks per hand using MediaPipe Tasks VIDEO mode + the shared
feature extractor, resamples to 30 frames, and saves (30, 126) .npy clips.
Never trains on raw video.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

import cv2
import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from signbridge.features import (  # noqa: E402
    DEFAULT_WINDOW_SIZE,
    interpolate_missing_frames,
    resample_sequence,
)
from signbridge.landmarks import HandLandmarkerWrapper  # noqa: E402


def load_vocabulary_labels(vocab_path: Path) -> set[str]:
    with open(vocab_path, "r", encoding="utf-8") as f:
        vocab = json.load(f)
    return {item["label"].lower(): item["id"] for item in vocab["signs"]}


def process_video_to_window(
    video_path: Path, landmarker: HandLandmarkerWrapper, target_frames: int = DEFAULT_WINDOW_SIZE
) -> np.ndarray | None:
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return None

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

    if len(frames) < 5:
        return None

    seq = np.stack(frames, axis=0)
    filled = interpolate_missing_frames(seq, mask, max_missing_ratio=0.40)
    if filled is None:
        return None
    return resample_sequence(filled, target_frames=target_frames)


def collect_from_include_dir(
    include_dir: Path,
    out_dir: Path,
    vocab_path: Path,
    task_path: Path,
    manifest_csv: Path | None = None,
) -> int:
    label_map = load_vocabulary_labels(vocab_path)
    landmarker = HandLandmarkerWrapper(task_path, running_mode="VIDEO")
    out_dir.mkdir(parents=True, exist_ok=True)
    saved = 0

    try:
        rows: list[tuple[Path, str, str]] = []
        if manifest_csv and manifest_csv.exists():
            with open(manifest_csv, "r", encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    lbl = row.get("label", "").strip().lower()
                    if lbl in label_map:
                        rows.append((
                            include_dir / row["relative_path"],
                            label_map[lbl],
                            row.get("signer_id", "include_unknown"),
                        ))
        else:
            for video_file in include_dir.rglob("*.mp4"):
                lbl = video_file.parent.name.strip().lower()
                if lbl in label_map:
                    rows.append((video_file, label_map[lbl], "include_unknown"))

        for idx, (vpath, sign_id, signer_id) in enumerate(rows):
            if not vpath.exists():
                continue
            win = process_video_to_window(vpath, landmarker)
            if win is None:
                continue
            sign_out = out_dir / sign_id
            sign_out.mkdir(parents=True, exist_ok=True)
            np.save(sign_out / f"{signer_id}_{idx:05d}.npy", win)
            saved += 1
    finally:
        landmarker.close()

    return saved


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract (30, 126) landmarks from INCLUDE videos.")
    parser.add_argument("--include-dir", type=Path, required=True, help="Local directory of INCLUDE category clips")
    parser.add_argument("--manifest", type=Path, default=None, help="Optional CSV with relative_path,label,signer_id")
    parser.add_argument("--out-dir", type=Path, default=BACKEND_DIR / "data" / "landmarks")
    args = parser.parse_args()

    count = collect_from_include_dir(
        include_dir=args.include_dir,
        out_dir=args.out_dir,
        vocab_path=BACKEND_DIR / "data" / "vocabulary.json",
        task_path=BACKEND_DIR / "models" / "hand_landmarker.task",
        manifest_csv=args.manifest,
    )
    print(f"Saved {count} (30, 126) landmark clips to {args.out_dir}")


if __name__ == "__main__":
    main()
