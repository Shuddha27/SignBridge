"""Offline TTS worker queue using pyttsx3 (FR-TTS-01 to FR-TTS-09).

Runs pyttsx3 in a dedicated daemon thread so runAndWait() never blocks Flask.
"""

from __future__ import annotations

import queue
import threading
from typing import Optional

try:
    import pyttsx3
except ImportError:  # pragma: no cover
    pyttsx3 = None


class OfflineTTSService:
    """Thread-safe offline speech service."""

    def __init__(self) -> None:
        self._queue: queue.Queue[Optional[tuple[str, int, float]]] = queue.Queue()
        self._available = pyttsx3 is not None
        self._thread = threading.Thread(target=self._worker, daemon=True)
        self._thread.start()

    @property
    def available(self) -> bool:
        return self._available

    def _worker(self) -> None:
        engine = None
        if pyttsx3 is not None:
            try:
                engine = pyttsx3.init()
            except Exception:
                self._available = False
                engine = None

        while True:
            item = self._queue.get()
            if item is None:
                break
            text, rate, volume = item
            if engine is not None:
                try:
                    engine.setProperty("rate", rate)
                    engine.setProperty("volume", volume)
                    engine.say(text)
                    engine.runAndWait()
                except Exception:
                    pass
            self._queue.task_done()

    def speak(self, text: str, rate: int = 175, volume: float = 1.0) -> bool:
        if not self._available or not text.strip():
            return False
        self._queue.put((text.strip(), rate, volume))
        return True

    def stop(self) -> None:
        while not self._queue.empty():
            try:
                self._queue.get_nowait()
                self._queue.task_done()
            except queue.Empty:
                break
