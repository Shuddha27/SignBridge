"""Common classifier interface & versioned model bundle loader (FR-REC-08, FR-REC-10)."""

from __future__ import annotations

import json
import pickle
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from .features import FeatureConfig


def create_sklearn_classifier(kind: str = "rf", random_state: int = 42):
    """Return an unfitted scikit-learn classifier behind a unified interface."""
    kind = kind.lower()
    if kind == "rf":
        return RandomForestClassifier(
            n_estimators=200,
            max_depth=None,
            n_jobs=-1,
            random_state=random_state,
            class_weight="balanced",
        )
    if kind == "svm":
        return Pipeline([
            ("scaler", StandardScaler()),
            ("svm", SVC(kernel="rbf", probability=True, C=2.0, random_state=random_state)),
        ])
    if kind == "knn":
        return Pipeline([
            ("scaler", StandardScaler()),
            ("knn", KNeighborsClassifier(n_neighbors=5, weights="distance")),
        ])
    raise ValueError(f"Unsupported classifier kind: {kind}")


@dataclass
class ModelBundle:
    """Loaded versioned model bundle."""

    version: str
    model: object
    label_map: Dict[int, str]
    feature_config: FeatureConfig
    metrics: dict

    def predict_top_k(self, feature_vec: np.ndarray, k: int = 3) -> Tuple[str, float, List[dict]]:
        probs = self.model.predict_proba(feature_vec.reshape(1, -1))[0]
        top_indices = np.argsort(probs)[::-1][:k]
        top_k = [
            {"label": self.label_map[int(i)], "confidence": float(probs[i])}
            for i in top_indices
        ]
        return top_k[0]["label"], top_k[0]["confidence"], top_k

    def save(self, bundle_dir: str | Path, manifest_hash: str) -> None:
        out = Path(bundle_dir)
        out.mkdir(parents=True, exist_ok=True)
        with open(out / "model.pkl", "wb") as f:
            pickle.dump(self.model, f)
        with open(out / "label_map.json", "w", encoding="utf-8") as f:
            json.dump({str(k): v for k, v in self.label_map.items()}, f, indent=2)
        with open(out / "feature_config.json", "w", encoding="utf-8") as f:
            json.dump(self.feature_config.to_dict(), f, indent=2)
        with open(out / "metrics.json", "w", encoding="utf-8") as f:
            json.dump(self.metrics, f, indent=2)
        (out / "manifest_hash.txt").write_text(manifest_hash, encoding="utf-8")

    @classmethod
    def load(cls, bundle_dir: str | Path) -> "ModelBundle":
        bdir = Path(bundle_dir)
        with open(bdir / "model.pkl", "rb") as f:
            model = pickle.load(f)
        with open(bdir / "label_map.json", "r", encoding="utf-8") as f:
            raw_map = json.load(f)
        label_map = {int(k): v for k, v in raw_map.items()}
        with open(bdir / "feature_config.json", "r", encoding="utf-8") as f:
            feat_cfg = FeatureConfig.from_dict(json.load(f))
        metrics_path = bdir / "metrics.json"
        metrics = json.loads(metrics_path.read_text(encoding="utf-8")) if metrics_path.exists() else {}
        return cls(
            version=bdir.name,
            model=model,
            label_map=label_map,
            feature_config=feat_cfg,
            metrics=metrics,
        )
