"""Tests for SentenceBuilder Confirm/Auto modes, undo, delete, replace, and clear."""

from signbridge.sentence import SentenceBuilder


def test_confirm_mode_is_default_and_waits_for_confirmation():
    sb = SentenceBuilder()
    assert sb.mode == "confirm"
    sb.offer_prediction("Hello")
    state = sb.state()
    assert state.pending_word == "Hello"
    assert state.words == []

    sb.confirm()
    assert sb.state().words == ["Hello"]
    assert sb.state().pending_word is None


def test_auto_mode_appends_immediately_and_supports_undo_replace_delete():
    sb = SentenceBuilder(mode="auto")
    sb.offer_prediction("I")
    sb.offer_prediction("Need")
    sb.offer_prediction("Water")
    assert sb.state().text == "I Need Water"

    assert sb.replace(2, "Medicine")
    assert sb.state().text == "I Need Medicine"

    sb.delete_last()
    assert sb.state().text == "I Need"

    assert sb.undo()
    assert sb.state().text == "I Need Medicine"

    sb.clear()
    assert sb.state().words == []
