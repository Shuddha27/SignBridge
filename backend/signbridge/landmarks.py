"""MediaPipe Tasks API HandLandmarker wrapper (IMAGE mode for live, VIDEO for clips).

Strictly uses `mp.tasks.vision.HandLandmarker` (never legacy `mp.solutions`).
Provides the single shared extraction path for live serving, Record mode, and dataset collection.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import cv2
import mediapipe as mp
import numpy as np

from .features import extract_frame_coords, sort_hands_by_handedness


@dataclass
class HandDetectionFrame:
    """Single-frame hand landmark detection result."""

    left_hand: Optional[np.ndarray]  # shape (21, 3) raw image coords or None
    right_hand: Optional[np.ndarray]  # shape (21, 3) raw image coords or None
    has_hands: bool
    normalised_126: np.ndarray  # shape (126,) wrist-normalised

    def to_overlay_landmarks(self) -> list[list[list[float]]]:
        """Return raw [x, y] landmark lists for browser skeleton overlay."""
        hands: list[list[list[float]]] = []
        for hand in (self.left_hand, self.right_hand):
            if hand is not None:
                hands.append([[float(pt[0]), float(pt[1])] for pt in hand])
        return hands


def _parse_result(result, mirrored: bool = False) -> HandDetectionFrame:
    detections: list[tuple[str, np.ndarray]] = []
    if result and result.hand_landmarks:
        for idx, hand_lms in enumerate(result.hand_landmarks):
            coords = np.array([[lm.x, lm.y, lm.z] for lm in hand_lms], dtype=np.float32)
            label = "Right"
            if result.handedness and idx < len(result.handedness) and result.handedness[idx]:
                label = result.handedness[idx][0].category_name or "Right"
            if mirrored:
                label = "Left" if label == "Right" else "Right"
            detections.append((label, coords))

    left_hand, right_hand = sort_hands_by_handedness(detections)
    normalised = extract_frame_coords(left_hand, right_hand)
    return HandDetectionFrame(
        left_hand=left_hand,
        right_hand=right_hand,
        has_hands=(left_hand is not None or right_hand is not None),
        normalised_126=normalised,
    )


class HandLandmarkerWrapper:
    """MediaPipe Tasks HandLandmarker wrapper.

    Uses `IMAGE` mode for live webcam frames (Section 3.3) and `VIDEO` mode
    only for offline prerecorded video files. Never mixes modes on one instance.
    """

    def __init__(
        self,
        model_path: str | Path,
        running_mode: str = "IMAGE",
        min_detection_confidence: float = 0.35,
        min_presence_confidence: float = 0.35,
        min_tracking_confidence: float = 0.50,
    ) -> None:
        self.model_path = Path(model_path)
        if not self.model_path.exists():
            raise FileNotFoundError(
                f"MediaPipe model file not found at {self.model_path}. "
                "Run setup.sh / setup.bat to download hand_landmarker.task."
            )

        mode_upper = running_mode.upper()
        if mode_upper not in ("IMAGE", "VIDEO"):
            raise ValueError(f"Unsupported running_mode={running_mode!r}; expected 'IMAGE' or 'VIDEO'.")
        self.running_mode = mode_upper

        base_options = mp.tasks.BaseOptions(model_asset_path=str(self.model_path))
        vision_mode = (
            mp.tasks.vision.RunningMode.IMAGE
            if mode_upper == "IMAGE"
            else mp.tasks.vision.RunningMode.VIDEO
        )
        options = mp.tasks.vision.HandLandmarkerOptions(
            base_options=base_options,
            running_mode=vision_mode,
            num_hands=2,
            min_hand_detection_confidence=min_detection_confidence,
            min_hand_presence_confidence=min_presence_confidence,
            min_tracking_confidence=min_tracking_confidence,
        )
        self._landmarker = mp.tasks.vision.HandLandmarker.create_from_options(options)

    def detect_image(self, bgr_frame: np.ndarray, mirrored: bool = False) -> HandDetectionFrame:
        """Detect hand landmarks on a single BGR frame in IMAGE mode."""
        if self.running_mode != "IMAGE":
            raise RuntimeError("detect_image requires running_mode='IMAGE'")
        rgb = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = self._landmarker.detect(mp_image)
        return _parse_result(result, mirrored=mirrored)

    def detect_video_frame(
        self, bgr_frame: np.ndarray, timestamp_ms: int, mirrored: bool = False
    ) -> HandDetectionFrame:
        """Detect hand landmarks on a prerecorded video frame in VIDEO mode."""
        if self.running_mode != "VIDEO":
            raise RuntimeError("detect_video_frame requires running_mode='VIDEO'")
        rgb = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = self._landmarker.detect_for_video(mp_image, timestamp_ms)
        return _parse_result(result, mirrored=mirrored)

    def close(self) -> None:
        self._landmarker.close()
