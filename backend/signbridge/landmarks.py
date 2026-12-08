"""MediaPipe Tasks API HandLandmarker wrapper (VIDEO and LIVE_STREAM modes).

Uses the modern MediaPipe Tasks API exclusively (never legacy mp.solutions).
Handedness convention: landmarks are extracted in image coordinates; when the
browser preview is mirrored (selfie-style), the frontend or caller passes
`mirrored=True` so handedness labels stay consistent with training data.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional

import cv2
import mediapipe as mp
import numpy as np


@dataclass
class HandDetectionFrame:
    """Single-frame hand landmark detection result."""

    timestamp_ms: int
    left_hand: Optional[np.ndarray]  # shape (21, 3) or None
    right_hand: Optional[np.ndarray]  # shape (21, 3) or None
    has_hands: bool


def _parse_result(result, timestamp_ms: int, mirrored: bool = False) -> HandDetectionFrame:
    left_hand: Optional[np.ndarray] = None
    right_hand: Optional[np.ndarray] = None

    if result and result.hand_landmarks:
        for idx, hand_lms in enumerate(result.hand_landmarks):
            coords = np.array([[lm.x, lm.y, lm.z] for lm in hand_lms], dtype=np.float32)
            label = "Right"
            if result.handedness and idx < len(result.handedness) and result.handedness[idx]:
                label = result.handedness[idx][0].category_name or "Right"

            if mirrored:
                label = "Left" if label == "Right" else "Right"

            if label == "Left" and left_hand is None:
                left_hand = coords
            elif right_hand is None:
                right_hand = coords
            elif left_hand is None:
                left_hand = coords

    return HandDetectionFrame(
        timestamp_ms=timestamp_ms,
        left_hand=left_hand,
        right_hand=right_hand,
        has_hands=(left_hand is not None or right_hand is not None),
    )


class HandLandmarkerWrapper:
    """Wrapper around MediaPipe HandLandmarker supporting VIDEO and LIVE_STREAM modes."""

    def __init__(
        self,
        model_path: str | Path,
        running_mode: str = "LIVE_STREAM",
        min_detection_confidence: float = 0.5,
        min_tracking_confidence: float = 0.5,
        on_live_result: Optional[Callable[[HandDetectionFrame], None]] = None,
    ) -> None:
        self.model_path = Path(model_path)
        if not self.model_path.exists():
            raise FileNotFoundError(
                f"MediaPipe model file not found at {self.model_path}. "
                "Download hand_landmarker.task and place it in backend/models/."
            )

        self.running_mode = running_mode
        self.on_live_result = on_live_result
        self._lock = threading.Lock()
        self._latest_frame: Optional[HandDetectionFrame] = None
        self._last_ts = -1

        base_options = mp.tasks.BaseOptions(model_asset_path=str(self.model_path))
        vision_mode = (
            mp.tasks.vision.RunningMode.LIVE_STREAM
            if running_mode == "LIVE_STREAM"
            else mp.tasks.vision.RunningMode.VIDEO
        )

        kwargs = dict(
            base_options=base_options,
            running_mode=vision_mode,
            num_hands=2,
            min_hand_detection_confidence=min_detection_confidence,
            min_hand_presence_confidence=min_detection_confidence,
            min_tracking_confidence=min_tracking_confidence,
        )
        if running_mode == "LIVE_STREAM":
            kwargs["result_callback"] = self._handle_async_result

        options = mp.tasks.vision.HandLandmarkerOptions(**kwargs)
        self._landmarker = mp.tasks.vision.HandLandmarker.create_from_options(options)

    def _handle_async_result(self, result, _output_image, timestamp_ms: int) -> None:
        parsed = _parse_result(result, timestamp_ms, mirrored=False)
        with self._lock:
            self._latest_frame = parsed
        if self.on_live_result:
            self.on_live_result(parsed)

    def _next_timestamp_ms(self) -> int:
        now_ms = int(time.monotonic() * 1000)
        if now_ms <= self._last_ts:
            now_ms = self._last_ts + 1
        self._last_ts = now_ms
        return now_ms

    def detect_live_async(self, bgr_frame: np.ndarray) -> Optional[HandDetectionFrame]:
        """Submit a BGR frame asynchronously in LIVE_STREAM mode and return latest result."""
        rgb = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        ts = self._next_timestamp_ms()
        self._landmarker.detect_async(mp_image, ts)
        with self._lock:
            return self._latest_frame

    def detect_video_frame(
        self, bgr_frame: np.ndarray, timestamp_ms: int, mirrored: bool = False
    ) -> HandDetectionFrame:
        """Synchronously detect landmarks on a video frame in VIDEO mode."""
        rgb = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = self._landmarker.detect_for_video(mp_image, timestamp_ms)
        return _parse_result(result, timestamp_ms, mirrored=mirrored)

    def close(self) -> None:
        self._landmarker.close()
