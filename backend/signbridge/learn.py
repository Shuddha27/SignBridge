"""Learn mode live scoring: compares a (30, 126) user window against a sign reference.

Computes separate scores for handshape, movement trajectory, and hand location
so the learner gets specific, encouraging feedback on what to adjust.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

import numpy as np

from .features import DEFAULT_WINDOW_SIZE, FRAME_COORD_DIM, compute_velocity, resample_sequence

PASS_THRESHOLD = 80


@dataclass
class LearnScoreResult:
    sign_id: str
    overall_score: int
    handshape_score: int
    movement_score: int
    location_score: int
    passed: bool
    weakest_part: str
    feedback: str

    def to_dict(self) -> dict:
        return {
            "sign_id": self.sign_id,
            "overall_score": self.overall_score,
            "handshape_score": self.handshape_score,
            "movement_score": self.movement_score,
            "location_score": self.location_score,
            "passed": self.passed,
            "weakest_part": self.weakest_part,
            "feedback": self.feedback,
        }


def _cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    na = float(np.linalg.norm(a))
    nb = float(np.linalg.norm(b))
    if na < 1e-6 and nb < 1e-6:
        return 1.0
    if na < 1e-6 or nb < 1e-6:
        return 0.0
    sim = float(np.dot(a, b) / (na * nb))
    return float(np.clip((sim + 1.0) / 2.0, 0.0, 1.0))


def _part_tip(weakest: str, passed: bool, sign_label: str) -> str:
    if passed:
        return f"Great job on {sign_label}! Clear handshape and steady movement."
    tips = {
        "handshape": f"Almost there for {sign_label} — check your finger curls and thumb position in the demo, then try again.",
        "movement": f"Good start on {sign_label} — match the direction and speed of the hand motion, then try again.",
        "location": f"Nice try on {sign_label} — check whether one or two hands are active and keep them centred in frame.",
    }
    return tips.get(weakest, "Take another look at the demo and try again!")


def score_attempt(
    live_window: np.ndarray,
    reference_window: Optional[np.ndarray],
    sign_id: str,
    sign_label: str,
    model_confidence: Optional[float] = None,
) -> LearnScoreResult:
    """Score a (T, 126) user window against the reference (30, 126) window."""
    live = resample_sequence(live_window, DEFAULT_WINDOW_SIZE)

    if reference_window is None or reference_window.shape != (DEFAULT_WINDOW_SIZE, FRAME_COORD_DIM):
        conf_pct = int(round(float(np.clip(model_confidence or 0.0, 0.0, 1.0)) * 100))
        passed = conf_pct >= PASS_THRESHOLD
        return LearnScoreResult(
            sign_id=sign_id,
            overall_score=conf_pct,
            handshape_score=conf_pct,
            movement_score=conf_pct,
            location_score=conf_pct,
            passed=passed,
            weakest_part="handshape",
            feedback=_part_tip("handshape", passed, sign_label),
        )

    ref = resample_sequence(reference_window, DEFAULT_WINDOW_SIZE)

    # 1. Handshape: average frame-wise cosine similarity across active hand landmarks
    frame_sims = [_cosine_similarity(live[t], ref[t]) for t in range(DEFAULT_WINDOW_SIZE)]
    handshape_raw = float(np.mean(frame_sims))

    # 2. Movement: velocity trajectory similarity
    live_vel = compute_velocity(live)
    ref_vel = compute_velocity(ref)
    vel_sims = [_cosine_similarity(live_vel[t], ref_vel[t]) for t in range(DEFAULT_WINDOW_SIZE)]
    movement_raw = float(np.mean(vel_sims))

    # 3. Location / handedness presence: compare left vs right hand energy balance
    live_left = float(np.mean(np.abs(live[:, :63]) > 1e-4))
    live_right = float(np.mean(np.abs(live[:, 63:]) > 1e-4))
    ref_left = float(np.mean(np.abs(ref[:, :63]) > 1e-4))
    ref_right = float(np.mean(np.abs(ref[:, 63:]) > 1e-4))
    loc_diff = (abs(live_left - ref_left) + abs(live_right - ref_right)) / 2.0
    location_raw = float(np.clip(1.0 - loc_diff, 0.0, 1.0))

    handshape_score = int(round(handshape_raw * 100))
    movement_score = int(round(movement_raw * 100))
    location_score = int(round(location_raw * 100))

    # Blend geometric match with model confidence when available
    geom_overall = 0.45 * handshape_raw + 0.35 * movement_raw + 0.20 * location_raw
    if model_confidence is not None:
        blended = 0.65 * geom_overall + 0.35 * float(np.clip(model_confidence, 0.0, 1.0))
    else:
        blended = geom_overall

    overall_score = int(round(float(np.clip(blended * 100, 0, 100))))
    part_scores = {
        "handshape": handshape_score,
        "movement": movement_score,
        "location": location_score,
    }
    weakest = min(part_scores, key=lambda k: part_scores[k])
    passed = overall_score >= PASS_THRESHOLD

    return LearnScoreResult(
        sign_id=sign_id,
        overall_score=overall_score,
        handshape_score=handshape_score,
        movement_score=movement_score,
        location_score=location_score,
        passed=passed,
        weakest_part=weakest,
        feedback=_part_tip(weakest, passed, sign_label),
    )
