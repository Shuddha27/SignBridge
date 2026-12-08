"""Model evaluation script: precision/recall/F1, confusion matrix, latency (FR-TRN-07)."""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import yaml
from sklearn.metrics import classification_report, confusion_matrix

from signbridge.classifier import ModelBundle
from signbridge.features import build_window_features

BASE_DIR = Path(__file__).resolve().parent.parent


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate a saved SignBridge model bundle.")
    parser.add_argument("--bundle", default="models/bundles/v0.1.0")
    args = parser.parse_args()

    cfg = yaml.safe_load((BASE_DIR / "config.yaml").read_text(encoding="utf-8"))
    bundle = ModelBundle.load(BASE_DIR / args.bundle)
    df = pd.read_csv(BASE_DIR / cfg["paths"]["manifest_csv"])
    df = df[df["quality_flag"] == "ok"].reset_index(drop=True)

    X = np.stack([build_window_features(np.load(BASE_DIR / p), bundle.feature_config) for p in df["file_path"]])
    label_to_idx = {v: k for k, v in bundle.label_map.items()}
    y_true = np.array([label_to_idx[lbl] for lbl in df["label"]], dtype=np.int64)

    t0 = time.perf_counter()
    y_pred = bundle.model.predict(X)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    per_window_ms = elapsed_ms / max(1, len(X))

    names = [bundle.label_map[i] for i in sorted(bundle.label_map)]
    report = classification_report(y_true, y_pred, target_names=names, output_dict=True)
    cm = confusion_matrix(y_true, y_pred)

    out_dir = BASE_DIR / args.bundle
    (out_dir / "eval_report.json").write_text(json.dumps({
        "per_window_inference_ms": per_window_ms,
        "report": report,
    }, indent=2), encoding="utf-8")
    pd.DataFrame(cm, index=names, columns=names).to_csv(out_dir / "confusion_matrix.csv")

    fig, ax = plt.subplots(figsize=(8, 8))
    ax.imshow(cm, cmap="Greens")
    ax.set_xticks(range(len(names)))
    ax.set_yticks(range(len(names)))
    ax.set_xticklabels(names, rotation=45, ha="right")
    ax.set_yticklabels(names)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("True")
    ax.set_title(f"SignBridge Confusion Matrix ({bundle.version})")
    fig.tight_layout()
    fig.savefig(out_dir / "confusion_matrix.png", dpi=150)
    print(f"Evaluation complete. Inference: {per_window_ms:.2f} ms/window -> {out_dir}")


if __name__ == "__main__":
    main()
