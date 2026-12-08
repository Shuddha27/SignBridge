"""Standalone OpenCV + MediaPipe Tasks HandLandmarker live webcam test.

Uses `cv2.VideoCapture` + the exact shared `HandLandmarkerWrapper` (IMAGE mode)
and `SlidingWindowBuffer` to verify 15+ FPS hand detection and (30, 126) windows.
Press 'q' to quit.
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

import cv2
import yaml

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from signbridge.features import FeatureConfig, SlidingWindowBuffer  # noqa: E402
from signbridge.landmarks import HandLandmarkerWrapper  # noqa: E402

HAND_CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (0, 17), (17, 18), (18, 19), (19, 20),
]


def draw_landmarks_bgr(frame, overlay_hands: list[list[list[float]]]) -> None:
    h, w = frame.shape[:2]
    for hand in overlay_hands:
        for a, b in HAND_CONNECTIONS:
            pa, pb = hand[a], hand[b]
            cv2.line(frame, (int(pa[0] * w), int(pa[1] * h)), (int(pb[0] * w), int(pb[1] * h)), (248, 140, 129), 2)
        for pt in hand:
            cv2.circle(frame, (int(pt[0] * w), int(pt[1] * h)), 4, (11, 158, 245), -1)


def main() -> None:
    with open(BACKEND_DIR / "config.yaml", "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    task_path = BACKEND_DIR / cfg["paths"]["hand_landmarker_task"]
    landmarker = HandLandmarkerWrapper(task_path, running_mode="IMAGE")
    buf = SlidingWindowBuffer(FeatureConfig(window_size=cfg["recognition"]["window_size"]))

    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        raise RuntimeError("Could not open webcam with OpenCV (VideoCapture(0)).")

    try:
        while True:
            t0 = time.perf_counter()
            ok, frame = cap.read()
            if not ok:
                break
            frame = cv2.flip(frame, 1)
            det = landmarker.detect_image(frame, mirrored=False)
            buf.push(det.left_hand, det.right_hand)
            draw_landmarks_bgr(frame, det.to_overlay_landmarks())

            fps = 1.0 / max(1e-4, time.perf_counter() - t0)
            status = f"Hands: {'YES' if det.has_hands else 'NO'} | Window: {len(buf)}/30 | {fps:.1f} FPS"
            cv2.putText(frame, status, (12, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (79, 70, 229), 2)
            cv2.imshow("SignBridge OpenCV + MediaPipe Hand Detection", frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
    finally:
        cap.release()
        cv2.destroyAllWindows()
        landmarker.close()


if __name__ == "__main__":
    main()
