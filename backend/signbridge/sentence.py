"""Sentence builder supporting Confirm (default) and Auto modes with full undo."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Optional

InputMode = Literal["confirm", "auto"]


@dataclass
class SentenceState:
    mode: InputMode
    words: list[str]
    pending_word: Optional[str]
    text: str
    can_undo: bool


class SentenceBuilder:
    """Manages confirmed words, pending confirmation, undo stack, and word replacement."""

    def __init__(self, mode: InputMode = "confirm") -> None:
        self.mode: InputMode = mode
        self._words: list[str] = []
        self._pending: Optional[str] = None
        self._history: list[tuple[list[str], Optional[str]]] = []

    def _snapshot(self) -> None:
        self._history.append((list(self._words), self._pending))
        if len(self._history) > 50:
            self._history.pop(0)

    def set_mode(self, mode: InputMode) -> None:
        if mode not in ("confirm", "auto"):
            raise ValueError(f"Invalid mode: {mode!r}")
        self.mode = mode

    def offer_prediction(self, word: str) -> bool:
        """Accept a stabilised prediction: stage in Confirm mode, append in Auto mode."""
        clean = word.strip()
        if not clean:
            return False
        if self.mode == "auto":
            self._snapshot()
            self._words.append(clean)
            self._pending = None
            return True
        self._pending = clean
        return True

    def confirm(self, word: Optional[str] = None) -> Optional[str]:
        """Confirm the pending word (or an explicit top-3 candidate)."""
        chosen = (word.strip() if word else None) or self._pending
        if not chosen:
            return None
        self._snapshot()
        self._words.append(chosen)
        self._pending = None
        return chosen

    def dismiss_pending(self) -> None:
        self._pending = None

    def delete_last(self) -> Optional[str]:
        if not self._words:
            return None
        self._snapshot()
        return self._words.pop()

    def clear(self) -> None:
        if not self._words and self._pending is None:
            return
        self._snapshot()
        self._words.clear()
        self._pending = None

    def replace(self, index: int, new_word: str) -> bool:
        clean = new_word.strip()
        if not clean or index < 0 or index >= len(self._words):
            return False
        self._snapshot()
        self._words[index] = clean
        return True

    def undo(self) -> bool:
        if not self._history:
            return False
        prev_words, prev_pending = self._history.pop()
        self._words = prev_words
        self._pending = prev_pending
        return True

    def state(self) -> SentenceState:
        return SentenceState(
            mode=self.mode,
            words=list(self._words),
            pending_word=self._pending,
            text=" ".join(self._words),
            can_undo=len(self._history) > 0,
        )

    def to_dict(self) -> dict:
        s = self.state()
        return {
            "mode": s.mode,
            "words": s.words,
            "pending_word": s.pending_word,
            "text": s.text,
            "can_undo": s.can_undo,
        }
