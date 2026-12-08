"""Tests for StabilityFilter, Idle rejection, and ModelBundle top-3 predictions."""

import numpy as np
from sklearn.dummy import DummyClassifier

from signbridge.features import FeatureConfig
from signbridge.model import IDLE_LABEL, ModelBundle, StabilityFilter


def test_stability_filter_requires_k_windows_and_threshold():
    sf = StabilityFilter(confidence_threshold=0.80, stability_windows=5, cooldown_seconds=1.0)

    # Below confidence -> Not sure
    d = sf.update("hello", 0.65, now=1.0)
    assert d.is_uncertain and not d.accepted and d.label == "Not sure"

    # 4 consecutive high-confidence windows -> not yet accepted
    for i in range(4):
        d = sf.update("hello", 0.90, now=2.0 + i * 0.1)
        assert not d.accepted

    # 5th window -> accepted
    d = sf.update("hello", 0.92, now=2.5)
    assert d.accepted and d.label == "hello"


def test_idle_resets_streak_and_never_accepts():
    sf = StabilityFilter(confidence_threshold=0.80, stability_windows=5)
    sf.update("water", 0.90, now=1.0)
    sf.update("water", 0.90, now=1.1)
    d = sf.update(IDLE_LABEL, 0.95, now=1.2)
    assert d.is_idle and not d.accepted
    d2 = sf.update("water", 0.90, now=1.3)
    assert not d2.accepted and d2.streak == 1


def test_model_bundle_top_k_excludes_idle():
    X = np.zeros((4, 3780), dtype=np.float32)
    y = np.array(["hello", "water", "help", IDLE_LABEL])
    clf = DummyClassifier(strategy="uniform", random_state=0).fit(X, y)
    bundle = ModelBundle(clf, sorted(set(y)), FeatureConfig())
    _, _, top3 = bundle.predict_with_top_k(X[0], k=3)
    assert len(top3) <= 3
    assert all(c["label"] != IDLE_LABEL for c in top3)
