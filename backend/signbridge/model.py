"""Model bundle loading, top-3 prediction, Idle rejection & K-window stability filter."""

from __future__ import annotations

import json
import pickle
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

import numpy as np

from .features import FeatureConfig

IDLE_LABEL = "Idle"


@dataclass
class StabilityDecision:
    label: str
    confidence: float
    accepted: bool
    is_idle: bool
    is_uncertain: bool
    streak: int


class StabilityFilter:
    """Requires confidence >= threshold AND K consecutive identical windows."""

    def __init__(
        self,
        confidence_threshold: float = 0.80,
        stability_windows: int = 5,
        cooldown_seconds: float = 1.0,
        idle_label: str = IDLE_LABEL,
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

    def configure(
        self,
        confidence_threshold: Optional[float] = None,
        stability_windows: Optional[int] = None,
        cooldown_seconds: Optional[float] = None,
    ) -> None:
        if confidence_threshold is not None:
            self.confidence_threshold = float(confidence_threshold)
        if stability_windows is not None:
            self.stability_windows = int(stability_windows)
        if cooldown_seconds is not None:
            self.cooldown_seconds = float(cooldown_seconds)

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
                streak=0,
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
                streak=0,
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
                    streak=self.stability_windows,
                )

        return StabilityDecision(
            label=label,
            confidence=confidence,
            accepted=False,
            is_idle=False,
            is_uncertain=False,
            streak=self._streak_count,
        )


class ModelBundle:
    """Versioned scikit-learn classifier bundle with its exact FeatureConfig."""

    def __init__(
        self,
        estimator: Any,
        classes: list[str],
        feature_config: FeatureConfig,
        model_type: str = "random_forest",
        metadata: Optional[dict] = None,
    ) -> None:
        self.estimator = estimator
        self.classes = list(classes)
        self.feature_config = feature_config
        self.model_type = model_type
        self.metadata = metadata or {}

    def predict_with_top_k(
        self, feature_vector: np.ndarray, k: int = 3
    ) -> tuple[str, float, list[dict[str, Any]]]:
        """Return (top_label, top_confidence, top_k_non_idle_candidates)."""
        x = np.asarray(feature_vector, dtype=np.float32).reshape(1, -1)
        if hasattr(self.estimator, "predict_proba"):
            probs = self.estimator.predict_proba(x)[0]
            est_classes = list(getattr(self.estimator, "classes_", self.classes))
        else:
            pred = self.estimator.predict(x)[0]
            est_classes = self.classes
            probs = np.array([1.0 if c == pred else 0.0 for c in est_classes], dtype=np.float32)

        order = np.argsort(probs)[::-1]
        top_idx = int(order[0])
        top_label = str(est_classes[top_idx])
        top_conf = float(probs[top_idx])

        top_k: list[dict[str, Any]] = []
        for idx in order:
            lbl = str(est_classes[int(idx)])
            if lbl == IDLE_LABEL:
                continue
            top_k.append({"label": lbl, "confidence": round(float(probs[int(idx)]), 4)})
            if len(top_k) >= k:
                break

        return top_label, top_conf, top_k

    def save(self, bundle_dir: str | Path) -> Path:
        out_dir = Path(bundle_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        with open(out_dir / "model.pkl", "wb") as f:
            pickle.dump(self.estimator, f)
        meta = {
            "model_type": self.model_type,
            "classes": self.classes,
            "feature_config": self.feature_config.to_dict(),
            "metadata": self.metadata,
        }
        with open(out_dir / "meta.json", "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2)
        return out_dir

    @classmethod
    def load(cls, bundle_dir: str | Path) -> "ModelBundle":
        bdir = Path(bundle_dir)
        with open(bdir / "model.pkl", "rb") as f:
            estimator = pickle.load(f)
        with open(bdir / "meta.json", "r", encoding="utf-8") as f:
            meta = json.load(f)
        return cls(
            estimator=estimator,
            classes=meta["classes"],
            feature_config=FeatureConfig.from_dict(meta["feature_config"]),
            model_type=meta.get("model_type", "random_forest"),
            metadata=meta.get("metadata", {}),
        )
