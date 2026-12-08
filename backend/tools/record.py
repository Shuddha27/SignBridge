"""Record mode backend helper: validate & save consent-gated (30, 126) landmark takes."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from signbridge.features import DEFAULT_WINDOW_SIZE, FRAME_COORD_DIM, resample_sequence


def save_recorded_take(
    sequence: np.ndarray,
    sign_id: str,
    signer_id: str,
    consent_granted: bool,
    landmarks_dir: Path,
) -> Path:
    """Save a kept Record-mode take as a (30, 126) .npy file. Never saves raw video."""
    if not consent_granted:
        raise PermissionError("Explicit on-screen consent is required before saving landmark takes.")

    clean_sign = "".join(c for c in sign_id.strip() if c.isalnum() or c in ("_", "-"))
    clean_signer = "".join(c for c in signer_id.strip() if c.isalnum() or c in ("_", "-")) or "local"
    if not clean_sign:
        raise ValueError("Invalid sign_id")

    win = resample_sequence(np.asarray(sequence, dtype=np.float32), DEFAULT_WINDOW_SIZE)
    if win.shape != (DEFAULT_WINDOW_SIZE, FRAME_COORD_DIM):
        raise ValueError(f"Expected ({DEFAULT_WINDOW_SIZE}, {FRAME_COORD_DIM}), got {win.shape}")

    out_dir = landmarks_dir / clean_sign
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
    out_path = out_dir / f"{clean_signer}_rec_{stamp}.npy"
    np.save(out_path, win)
    return out_path
