"""Offline text-to-speech service using pyttsx3 (OS voices only, never gTTS)."""

from __future__ import annotations

import queue
import threading
from typing import Optional

try:
    import pyttsx3
except ImportError:  # pragma: no cover
    pyttsx3 = None


class OfflineTTSService:
    """Thread-safe offline speech queue running in a dedicated daemon thread."""

    def __init__(self) -> None:
        self._queue: queue.Queue[Optional[tuple[str, int, float, Optional[str]]]] = queue.Queue()
        self._available = pyttsx3 is not None
        self._voices: list[dict[str, str]] = []
        self._active_engine = None
        self._engine_lock = threading.Lock()
        self._ready_event = threading.Event()
        self._thread = threading.Thread(target=self._worker, daemon=True)
        self._thread.start()
        self._ready_event.wait(timeout=2.0)

    @property
    def available(self) -> bool:
        return self._available

    def list_voices(self) -> list[dict[str, str]]:
        return list(self._voices)

    def _worker(self) -> None:
        engine = None
        if pyttsx3 is not None:
            try:
                engine = pyttsx3.init()
                with self._engine_lock:
                    self._active_engine = engine
                raw_voices = engine.getProperty("voices") or []
                self._voices = [
                    {
                        "id": str(v.id),
                        "name": str(getattr(v, "name", v.id)),
                        "languages": ",".join(str(x) for x in (getattr(v, "languages", []) or [])),
                    }
                    for v in raw_voices
                ]
            except Exception:
                self._available = False
                engine = None
        self._ready_event.set()

        while True:
            item = self._queue.get()
            if item is None:
                break
            text, rate, volume, voice_id = item
            if engine is not None:
                try:
                    if voice_id:
                        engine.setProperty("voice", voice_id)
                    engine.setProperty("rate", int(rate))
                    engine.setProperty("volume", float(volume))
                    engine.say(text)
                    engine.runAndWait()
                except Exception:
                    pass
            self._queue.task_done()

    def speak(
        self,
        text: str,
        rate: int = 175,
        volume: float = 1.0,
        voice_id: Optional[str] = None,
    ) -> bool:
        clean = text.strip()
        if not self._available or not clean:
            return False
        self._queue.put((clean, rate, volume, voice_id))
        return True

    def stop(self) -> None:
        while not self._queue.empty():
            try:
                self._queue.get_nowait()
                self._queue.task_done()
            except queue.Empty:
                break
        with self._engine_lock:
            if self._active_engine is not None:
                try:
                    self._active_engine.stop()
                except Exception:
                    pass
