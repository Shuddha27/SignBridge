"""Confidence threshold, K-window stability, Idle rejection & cooldown (FR-REC-03, FR-REC-04)."""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Optional


@dataclass
class StabilityDecision:
    label: str
    confidence: float
    accepted: bool
    is_idle: bool
    is_uncertain: bool


class StabilityFilter:
    """Prevents flickering and false accepts by requiring K consecutive stable windows."""

    def __init__(
        self,
        confidence_threshold: float = 0.80,
        stability_windows: int = 5,
        cooldown_seconds: float = 1.0,
        idle_label: str = "Idle",
    ) -> None:
        self.confidence_threshold = confidence_threshold
        self.stability_windows = stability_windows
        self.cooldown_seconds = cooldown_seconds
        self.idle_label = idle_label

        self._streak_label: Optional[str] = None
        self._streak_count: int = 0
        self._last_accepted_label: Optional[str] = None
        self._last_accepted_ts: float = 0.0

    def reset(self) -> None:
        self._streak_label = None
        self._streak_count = 0
        self._last_accepted_label = None

    def update(self, label: str, confidence: float, now: Optional[float] = None) -> StabilityDecision:
        ts = time.monotonic() if now is None else now

        if label == self.idle_label:
            self._streak_label = None
            self._streak_count = 0
            self._last_accepted_label = None
            return StabilityDecision(
                label=self.idle_label,
                confidence=confidence,
                accepted=False,
                is_idle=True,
                is_uncertain=False,
            )

        if confidence < self.confidence_threshold:
            self._streak_label = None
            self._streak_count = 0
            return StabilityDecision(
                label="Not sure",
                confidence=confidence,
                accepted=False,
                is_idle=False,
                is_uncertain=True,
            )

        if label == self._streak_label:
            self._streak_count += 1
        else:
            self._streak_label = label
            self._streak_count = 1

        if self._streak_count >= self.stability_windows:
            in_cooldown = (
                self._last_accepted_label == label
                and (ts - self._last_accepted_ts) < self.cooldown_seconds
            )
            if not in_cooldown:
                self._last_accepted_label = label
                self._last_accepted_ts = ts
                self._streak_count = 0
                return StabilityDecision(
                    label=label,
                    confidence=confidence,
                    accepted=True,
                    is_idle=False,
                    is_uncertain=False,
                )

        return StabilityDecision(
            label=label,
            confidence=confidence,
            accepted=False,
            is_idle=False,
            is_uncertain=False,
        )
