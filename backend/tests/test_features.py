"""Unit tests for shared feature extraction (FR-FEAT-01 to FR-FEAT-06)."""

import numpy as np

from signbridge.features import (
    FeatureConfig,
    SlidingWindowBuffer,
    build_window_features,
    extract_frame_coords,
    interpolate_missing_frames,
    normalise_single_hand,
)


def test_wrist_normalisation_translation_and_scale_invariance():
    hand = np.arange(63, dtype=np.float32).reshape(21, 3)
    norm1 = normalise_single_hand(hand)
    norm2 = normalise_single_hand((hand + 5.0) * 3.0)
    assert np.allclose(norm1, norm2, atol=1e-5)
    assert np.allclose(norm1[:3], [0.0, 0.0, 0.0])


def test_missing_hand_interpolation_and_rejection():
    seq = np.ones((10, 126), dtype=np.float32)
    mask_ok = [True] * 8 + [False, False]  # 20% missing <= 30%
    assert interpolate_missing_frames(seq, mask_ok, max_missing_ratio=0.30) is not None

    mask_bad = [True] * 5 + [False] * 5  # 50% missing > 30%
    assert interpolate_missing_frames(seq, mask_bad, max_missing_ratio=0.30) is None


def test_sliding_window_matches_batch_feature_vector():
    cfg = FeatureConfig(window_size=30, include_velocity=True)
    buf = SlidingWindowBuffer(cfg)
    seq = []
    for i in range(30):
        hand = np.full((21, 3), float(i + 1), dtype=np.float32)
        hand[0] = [0.0, 0.0, 0.0]
        buf.push(hand, None)
        seq.append(extract_frame_coords(hand, None))

    live_vec = buf.get_feature_vector()
    batch_vec = build_window_features(np.stack(seq, axis=0), cfg)
    assert live_vec is not None
    assert np.array_equal(live_vec, batch_vec)
