"""SHARED feature extraction module (FR-FEAT-01 to FR-FEAT-07).

Used identically by data collection, training, evaluation, and live inference
to eliminate train/serve skew.
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass, asdict
from typing import Deque, Optional, Sequence

import numpy as np

NUM_LANDMARKS_PER_HAND = 21
COORDS_PER_LANDMARK = 3
HAND_FEATURE_DIM = NUM_LANDMARKS_PER_HAND * COORDS_PER_LANDMARK  # 63
FRAME_COORD_DIM = HAND_FEATURE_DIM * 2  # 126 (Left + Right)


@dataclass
class FeatureConfig:
    """Versioned feature configuration saved inside every model bundle."""

    version: str = "1.0.0"
    window_size: int = 30
    include_velocity: bool = True
    max_missing_hand_ratio: float = 0.30

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "FeatureConfig":
        return cls(**data)


def normalise_single_hand(hand: Optional[np.ndarray]) -> np.ndarray:
    """Translate relative to wrist (landmark 0) and scale by hand size (max norm)."""
    if hand is None:
        return np.zeros(HAND_FEATURE_DIM, dtype=np.float32)

    pts = np.asarray(hand, dtype=np.float32).reshape(NUM_LANDMARKS_PER_HAND, COORDS_PER_LANDMARK)
    wrist = pts[0].copy()
    centred = pts - wrist
    scale = float(np.max(np.linalg.norm(centred, axis=1)))
    if scale > 1e-6:
        centred = centred / scale
    return centred.reshape(-1)


def extract_frame_coords(
    left_hand: Optional[np.ndarray], right_hand: Optional[np.ndarray]
) -> np.ndarray:
    """Return 126-dim normalised vector: [left(63), right(63)]."""
    left_vec = normalise_single_hand(left_hand)
    right_vec = normalise_single_hand(right_hand)
    return np.concatenate([left_vec, right_vec], axis=0).astype(np.float32)


def interpolate_missing_frames(
    sequence: np.ndarray, has_hands_mask: Sequence[bool], max_missing_ratio: float = 0.30
) -> Optional[np.ndarray]:
    """Interpolate/zero-fill missing hand frames up to `max_missing_ratio`, else reject."""
    n_frames = len(sequence)
    if n_frames == 0:
        return None
    missing = sum(1 for present in has_hands_mask if not present)
    if (missing / n_frames) > max_missing_ratio:
        return None

    out = sequence.copy()
    valid_idx = [i for i, ok in enumerate(has_hands_mask) if ok]
    if not valid_idx:
        return None

    for i in range(n_frames):
        if not has_hands_mask[i]:
            nearest = min(valid_idx, key=lambda v: abs(v - i))
            out[i] = sequence[nearest]
    return out


def build_window_features(
    sequence: np.ndarray, config: FeatureConfig
) -> np.ndarray:
    """Convert a (T, 126) sequence into a flat feature vector for scikit-learn.

    Resamples to `config.window_size` frames if needed, then optionally appends
    frame-to-frame velocity features.
    """
    if len(sequence) != config.window_size:
        indices = np.linspace(0, len(sequence) - 1, config.window_size).astype(int)
        seq = sequence[indices]
    else:
        seq = sequence

    parts = [seq.reshape(-1)]
    if config.include_velocity:
        vel = np.diff(seq, axis=0, prepend=seq[:1])
        parts.append(vel.reshape(-1))
    return np.concatenate(parts, axis=0).astype(np.float32)


class SlidingWindowBuffer:
    """Maintains the latest N frames for real-time inference."""

    def __init__(self, config: FeatureConfig) -> None:
        self.config = config
        self._frames: Deque[np.ndarray] = deque(maxlen=config.window_size)
        self._mask: Deque[bool] = deque(maxlen=config.window_size)

    def push(self, left_hand: Optional[np.ndarray], right_hand: Optional[np.ndarray]) -> None:
        coords = extract_frame_coords(left_hand, right_hand)
        has_hands = left_hand is not None or right_hand is not None
        self._frames.append(coords)
        self._mask.append(has_hands)

    def clear(self) -> None:
        self._frames.clear()
        self._mask.clear()

    def get_feature_vector(self) -> Optional[np.ndarray]:
        if len(self._frames) < self.config.window_size:
            return None
        seq = np.stack(list(self._frames), axis=0)
        filled = interpolate_missing_frames(
            seq, list(self._mask), self.config.max_missing_hand_ratio
        )
        if filled is None:
            return None
        return build_window_features(filled, self.config)
