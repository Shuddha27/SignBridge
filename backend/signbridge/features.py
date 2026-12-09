"""Shared feature extraction & 30-frame window assembly.

Used identically by data collection, Record mode, training, evaluation,
Learn scoring, and live serving to eliminate train/serve skew.
"""

from __future__ import annotations

from collections import deque
from dataclasses import asdict, dataclass
from typing import Deque, Optional, Sequence

import numpy as np

NUM_LANDMARKS_PER_HAND = 21
COORDS_PER_LANDMARK = 3
HAND_FEATURE_DIM = NUM_LANDMARKS_PER_HAND * COORDS_PER_LANDMARK  # 63
FRAME_COORD_DIM = HAND_FEATURE_DIM * 2  # 126 (Left + Right)
DEFAULT_WINDOW_SIZE = 30
FLATTENED_BASE_DIM = DEFAULT_WINDOW_SIZE * FRAME_COORD_DIM  # 3,780


@dataclass
class FeatureConfig:
    """Versioned feature configuration saved inside every model bundle."""

    version: str = "2.1.0"
    window_size: int = DEFAULT_WINDOW_SIZE
    include_velocity: bool = False
    include_summary_stats: bool = False
    max_missing_hand_ratio: float = 0.30

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "FeatureConfig":
        return cls(**data)


def normalise_single_hand(hand: Optional[np.ndarray]) -> np.ndarray:
    """Translate landmarks relative to wrist (landmark 0) and scale by hand size.

    Zero-pads (63 zeros) when the hand is absent.
    """
    if hand is None:
        return np.zeros(HAND_FEATURE_DIM, dtype=np.float32)

    pts = np.asarray(hand, dtype=np.float32).reshape(NUM_LANDMARKS_PER_HAND, COORDS_PER_LANDMARK)
    wrist = pts[0].copy()
    centred = pts - wrist
    scale = float(np.max(np.linalg.norm(centred, axis=1)))
    if scale > 1e-6:
        centred = centred / scale
    return centred.reshape(-1)


def sort_hands_by_handedness(
    detections: Sequence[tuple[str, np.ndarray]],
) -> tuple[Optional[np.ndarray], Optional[np.ndarray]]:
    """Sort detected hands deterministically into (left_hand, right_hand)."""
    left_hand: Optional[np.ndarray] = None
    right_hand: Optional[np.ndarray] = None

    for handedness, coords in detections:
        label = (handedness or "Right").strip().lower()
        if label == "left" and left_hand is None:
            left_hand = coords
        elif right_hand is None:
            right_hand = coords
        elif left_hand is None:
            left_hand = coords

    return left_hand, right_hand


def extract_frame_coords(
    left_hand: Optional[np.ndarray], right_hand: Optional[np.ndarray]
) -> np.ndarray:
    """Return exact 126-dim wrist-normalised vector: [left(63), right(63)]."""
    left_vec = normalise_single_hand(left_hand)
    right_vec = normalise_single_hand(right_hand)
    return np.concatenate([left_vec, right_vec], axis=0).astype(np.float32)


def resample_sequence(sequence: np.ndarray, target_frames: int = DEFAULT_WINDOW_SIZE) -> np.ndarray:
    """Resample a (T, 126) landmark sequence to (target_frames, 126)."""
    arr = np.asarray(sequence, dtype=np.float32)
    if arr.ndim != 2 or arr.shape[1] != FRAME_COORD_DIM:
        raise ValueError(f"Expected sequence shape (T, {FRAME_COORD_DIM}), got {arr.shape}")
    if len(arr) == 0:
        raise ValueError("Cannot resample an empty sequence")
    if len(arr) == target_frames:
        return arr.copy()
    indices = np.linspace(0, len(arr) - 1, target_frames).astype(int)
    return arr[indices].astype(np.float32)


def compute_velocity(sequence: np.ndarray) -> np.ndarray:
    """Compute frame-to-frame velocity features of shape (T, 126)."""
    return np.diff(sequence, axis=0, prepend=sequence[:1]).astype(np.float32)


def interpolate_missing_frames(
    sequence: np.ndarray, has_hands_mask: Sequence[bool], max_missing_ratio: float = 0.30
) -> Optional[np.ndarray]:
    """Interpolate/nearest-fill missing hand frames up to `max_missing_ratio`, else reject."""
    n_frames = len(sequence)
    if n_frames == 0:
        return None
    missing = sum(1 for present in has_hands_mask if not present)
    if (missing / n_frames) > max_missing_ratio:
        return None

    valid_idx = [i for i, ok in enumerate(has_hands_mask) if ok]
    if not valid_idx:
        return None

    out = sequence.copy()
    for i in range(n_frames):
        if not has_hands_mask[i]:
            nearest = min(valid_idx, key=lambda v: abs(v - i))
            out[i] = sequence[nearest]
    return out


def build_window_features(sequence: np.ndarray, config: FeatureConfig) -> np.ndarray:
    """Convert a (T, 126) sequence into a flat feature vector for scikit-learn.

    Default (include_velocity=False, include_summary_stats=False): 30 * 126 = 3,780 features.
    Optional velocity and temporal summary stats (mean, std, min, max, end-start)
    improve shift-invariance for dynamic signs while keeping one shared path.
    """
    seq = resample_sequence(sequence, config.window_size)
    parts = [seq.reshape(-1)]
    if config.include_velocity:
        parts.append(compute_velocity(seq).reshape(-1))
    if getattr(config, "include_summary_stats", False):
        mean = np.mean(seq, axis=0)
        std = np.std(seq, axis=0)
        mn = np.min(seq, axis=0)
        mx = np.max(seq, axis=0)
        delta = seq[-1] - seq[0]
        parts.extend([mean, std, mn, mx, delta])
    return np.concatenate(parts, axis=0).astype(np.float32)


class SlidingWindowBuffer:
    """Maintains a fixed sliding window of 30 consecutive frames for live inference."""

    def __init__(self, config: FeatureConfig) -> None:
        self.config = config
        self._frames: Deque[np.ndarray] = deque(maxlen=config.window_size)
        self._mask: Deque[bool] = deque(maxlen=config.window_size)

    def __len__(self) -> int:
        return len(self._frames)

    def push(self, left_hand: Optional[np.ndarray], right_hand: Optional[np.ndarray]) -> np.ndarray:
        coords = extract_frame_coords(left_hand, right_hand)
        has_hands = left_hand is not None or right_hand is not None
        self._frames.append(coords)
        self._mask.append(has_hands)
        return coords

    def clear(self) -> None:
        self._frames.clear()
        self._mask.clear()

    def get_window_sequence(self) -> Optional[np.ndarray]:
        """Return interpolated (30, 126) window if buffer is full and valid."""
        if len(self._frames) < self.config.window_size:
            return None
        seq = np.stack(list(self._frames), axis=0)
        return interpolate_missing_frames(
            seq, list(self._mask), self.config.max_missing_hand_ratio
        )

    def get_feature_vector(self) -> Optional[np.ndarray]:
        filled = self.get_window_sequence()
        if filled is None:
            return None
        return build_window_features(filled, self.config)
