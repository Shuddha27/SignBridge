"""Unit tests for confidence threshold, K-window stability & cooldown."""

from signbridge.stability import StabilityFilter


def test_stability_requires_k_consecutive_windows():
    sf = StabilityFilter(confidence_threshold=0.80, stability_windows=3, cooldown_seconds=1.0)
    assert not sf.update("Hello", 0.90, now=0.0).accepted
    assert not sf.update("Hello", 0.90, now=0.1).accepted
    d3 = sf.update("Hello", 0.90, now=0.2)
    assert d3.accepted and d3.label == "Hello"


def test_low_confidence_returns_not_sure():
    sf = StabilityFilter(confidence_threshold=0.80, stability_windows=3)
    d = sf.update("Doctor", 0.65, now=0.0)
    assert d.is_uncertain and not d.accepted and d.label == "Not sure"


def test_cooldown_blocks_immediate_repeat_unless_idle():
    sf = StabilityFilter(confidence_threshold=0.80, stability_windows=2, cooldown_seconds=1.0)
    sf.update("Help", 0.9, now=0.0)
    assert sf.update("Help", 0.9, now=0.1).accepted

    # Within 1.0s cooldown: not accepted
    sf.update("Help", 0.9, now=0.2)
    assert not sf.update("Help", 0.9, now=0.3).accepted

    # Idle resets cooldown
    assert sf.update("Idle", 0.95, now=0.4).is_idle
    sf.update("Help", 0.9, now=0.5)
    assert sf.update("Help", 0.9, now=0.6).accepted
