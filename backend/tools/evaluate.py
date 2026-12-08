"""Per-sign and per-signer evaluation report for SignBridge."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from signbridge.model import ModelBundle  # noqa: E402
from tools.train import evaluate_per_sign_and_signer, load_dataset  # noqa: E402


def main() -> None:
    with open(BACKEND_DIR / "config.yaml", "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    bundle_dir = BACKEND_DIR / cfg["paths"]["active_bundle_dir"]
    landmarks_dir = BACKEND_DIR / cfg["paths"]["landmarks_dir"]

    bundle = ModelBundle.load(bundle_dir)
    X, y, groups = load_dataset(landmarks_dir, bundle.feature_config)
    preds = bundle.estimator.predict(X)
    report = evaluate_per_sign_and_signer(y, preds, groups)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
