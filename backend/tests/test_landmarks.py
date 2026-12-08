"""Tests for shared wrist-normalised landmark & 30-frame window feature extraction."""

import numpy as np

from signbridge.features import (
    DEFAULT_WINDOW_SIZE,
    FLATTENED_BASE_DIM,
    FRAME_COORD_DIM,
    FeatureConfig,
    SlidingWindowBuffer,
    build_window_features,
    extract_frame_coords,
    normalise_single_hand,
    sort_hands_by_handedness,
)


def test_normalise_single_hand_wrist_at_origin():
    hand = np.ones((21, 3), dtype=np.float32) * 2.0
    hand[1] = [4.0, 2.0, 2.0]
    norm = normalise_single_hand(hand).reshape(21, 3)
    assert np.allclose(norm[0], [0.0, 0.0, 0.0])
    assert np.max(np.linalg.norm(norm, axis=1)) <= 1.0001


def test_missing_hand_zero_padded_and_shape_126():
    hand = np.arange(63, dtype=np.float32).reshape(21, 3)
    vec = extract_frame_coords(None, hand)
    assert vec.shape == (FRAME_COORD_DIM,)
    assert np.allclose(vec[:63], 0.0)
    assert np.any(vec[63:] != 0.0)


def test_handedness_sort_orders_left_then_right():
    left = np.ones((21, 3), dtype=np.float32)
    right = np.full((21, 3), 2.0, dtype=np.float32)
    l_out, r_out = sort_hands_by_handedness([("Right", right), ("Left", left)])
    assert np.allclose(l_out, left)
    assert np.allclose(r_out, right)


def test_sliding_window_produces_exact_3780_features():
    cfg = FeatureConfig(window_size=DEFAULT_WINDOW_SIZE, include_velocity=False)
    buf = SlidingWindowBuffer(cfg)
    hand = np.random.default_rng(7).normal(size=(21, 3)).astype(np.float32)

    for _ in range(DEFAULT_WINDOW_SIZE):
        buf.push(None, hand)

    seq = buf.get_window_sequence()
    assert seq is not None
    assert seq.shape == (30, 126)

    feat = build_window_features(seq, cfg)
    assert feat.shape == (FLATTENED_BASE_DIM,)
