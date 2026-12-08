"""Landmark-only webcam data collection tool (FR-TRN-01, DAT-04, DAT-07).

Records 30-frame MediaPipe HandLandmarker sequences as .npy files into
`data/sequences/<label>/` and appends metadata to `data/manifest.csv`.
Never writes raw video or images to disk.
"""

from __future__ import annotations

import argparse
import csv
import time
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
import yaml

from signbridge.features import extract_frame_coords
from signbridge.landmarks import HandLandmarkerWrapper

BASE_DIR = Path(__file__).resolve().parent.parent


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect ISL landmark sequences (no video saved).")
    parser.add_argument("--label", required=True, help="Sign gloss label (e.g. Hello, Doctor, Idle)")
    parser.add_argument("--signer", required=True, help="Pseudonymous signer code (e.g. S01)")
    parser.add_argument("--samples", type=int, default=20, help="Number of sequences to record")
    parser.add_argument("--frames", type=int, default=30, help="Frames per sequence (default 30)")
    parser.add_argument("--lighting", default="normal", choices=["normal", "dim", "bright"])
    args = parser.parse_args()

    cfg = yaml.safe_load((BASE_DIR / "config.yaml").read_text(encoding="utf-8"))
    task_path = BASE_DIR / cfg["paths"]["hand_landmarker_task"]
    manifest_path = BASE_DIR / cfg["paths"]["manifest_csv"]
    seq_dir = BASE_DIR / "data" / "sequences" / args.label
    seq_dir.mkdir(parents=True, exist_ok=True)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)

    landmarker = HandLandmarkerWrapper(model_path=task_path, running_mode="VIDEO")
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        raise RuntimeError("Could not open webcam.")

    session_id = f"sess_{int(time.time())}"
    write_header = not manifest_path.exists()

    try:
        with open(manifest_path, "a", newline="", encoding="utf-8") as mf:
            writer = csv.writer(mf)
            if write_header:
                writer.writerow([
                    "sample_id", "label", "signer_id", "session_id",
                    "source", "licence", "date", "lighting", "quality_flag", "file_path",
                ])

            ts_ms = 0
            for idx in range(args.samples):
                # 2-second countdown before each sequence
                for sec in [2, 1]:
                    ret, frame = cap.read()
                    if ret:
                        cv2.putText(
                            frame, f"Sign: {args.label} ({idx+1}/{args.samples}) in {sec}s",
                            (20, 45), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 200, 100), 2,
                        )
                        cv2.imshow("SignBridge Collector (Landmarks Only)", frame)
                        cv2.waitKey(1000)

                seq = []
                for _ in range(args.frames):
                    ret, frame = cap.read()
                    if not ret:
                        continue
                    ts_ms += 33
                    det = landmarker.detect_video_frame(frame, ts_ms)
                    seq.append(extract_frame_coords(det.left_hand, det.right_hand))
                    cv2.putText(
                        frame, f"RECORDING: {args.label}",
                        (20, 45), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 80, 255), 2,
                    )
                    cv2.imshow("SignBridge Collector (Landmarks Only)", frame)
                    if cv2.waitKey(1) & 0xFF == 27:
                        return

                sample_id = f"{args.label}_{args.signer}_{session_id}_{idx:03d}"
                out_file = seq_dir / f"{sample_id}.npy"
                np.save(out_file, np.stack(seq, axis=0))
                writer.writerow([
                    sample_id, args.label, args.signer, session_id,
                    "own", "internal-consented", datetime.now(timezone.utc).isoformat(),
                    args.lighting, "ok", str(out_file.relative_to(BASE_DIR)),
                ])
                print(f"Saved {sample_id}")
    finally:
        cap.release()
        cv2.destroyAllWindows()
        landmarker.close()


if __name__ == "__main__":
    main()
