"""Train SignBridge baseline classifier (RandomForest / SVM / KNN) with signer-independent split.

Uses the exact same `build_window_features` extractor as live serving.
Supports `--bootstrap-if-missing` to generate deterministic prototype landmark
sequences for all 25 signs + Idle when no recorded/INCLUDE dataset is present yet.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import yaml
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from signbridge.features import (  # noqa: E402
    DEFAULT_WINDOW_SIZE,
    FRAME_COORD_DIM,
    FeatureConfig,
    build_window_features,
)
from signbridge.model import IDLE_LABEL, ModelBundle  # noqa: E402


def _generate_prototype_window(seed: int, two_handed: bool, is_dynamic: bool, is_idle: bool = False) -> np.ndarray:
    """Create a deterministic (30, 126) prototype landmark window for bootstrapping."""
    rng = np.random.default_rng(seed)
    base_right = rng.normal(0.0, 0.35, size=(21, 3)).astype(np.float32)
    base_right[0] = 0.0  # wrist at origin
    scale_r = float(np.max(np.linalg.norm(base_right, axis=1))) or 1.0
    base_right /= scale_r

    if two_handed:
        base_left = rng.normal(0.0, 0.35, size=(21, 3)).astype(np.float32)
        base_left[0] = 0.0
        scale_l = float(np.max(np.linalg.norm(base_left, axis=1))) or 1.0
        base_left /= scale_l
    else:
        base_left = np.zeros((21, 3), dtype=np.float32)

    if is_idle:
        base_right[:] = 0.0
        base_left[:] = 0.0

    seq = np.zeros((DEFAULT_WINDOW_SIZE, FRAME_COORD_DIM), dtype=np.float32)
    motion_vec = rng.normal(0.0, 0.04 if is_dynamic else 0.005, size=(21, 3)).astype(np.float32)
    motion_vec[0] = 0.0

    for t in range(DEFAULT_WINDOW_SIZE):
        phase = np.sin(2.0 * np.pi * t / DEFAULT_WINDOW_SIZE) if is_dynamic else 0.05 * (t / DEFAULT_WINDOW_SIZE)
        r_frame = (base_right + phase * motion_vec).reshape(-1)
        l_frame = (base_left - phase * motion_vec).reshape(-1) if two_handed else np.zeros(63, dtype=np.float32)
        seq[t, :63] = l_frame
        seq[t, 63:] = r_frame
    return seq


def bootstrap_landmarks(vocab_path: Path, landmarks_dir: Path, references_dir: Path) -> None:
    """Populate initial reference windows and bootstrap training clips for all 25 signs + Idle."""
    with open(vocab_path, "r", encoding="utf-8") as f:
        vocab = json.load(f)

    references_dir.mkdir(parents=True, exist_ok=True)
    landmarks_dir.mkdir(parents=True, exist_ok=True)

    signers = ["signer_a", "signer_b", "signer_c", "signer_d"]
    for idx, sign in enumerate(vocab["signs"]):
        sid = sign["id"]
        two_handed = sign.get("hands", 1) == 2
        is_dynamic = sign.get("type", "dynamic") == "dynamic"

        ref_win = _generate_prototype_window(seed=1000 + idx * 17, two_handed=two_handed, is_dynamic=is_dynamic)
        np.save(references_dir / f"{sid}.npy", ref_win)

        s_dir = landmarks_dir / sid
        s_dir.mkdir(parents=True, exist_ok=True)
        if not list(s_dir.glob("*.npy")):
            rng = np.random.default_rng(2000 + idx)
            for s_idx, signer in enumerate(signers):
                for take in range(4):
                    noise = rng.normal(0.0, 0.03 + 0.01 * s_idx, size=ref_win.shape).astype(np.float32)
                    sample = ref_win + noise
                    np.save(s_dir / f"{signer}_boot_{take:02d}.npy", sample)

    idle_dir = landmarks_dir / IDLE_LABEL
    idle_dir.mkdir(parents=True, exist_ok=True)
    if not list(idle_dir.glob("*.npy")):
        rng = np.random.default_rng(9999)
        for s_idx, signer in enumerate(signers):
            for take in range(6):
                idle_win = _generate_prototype_window(seed=9000 + s_idx * 10 + take, two_handed=False, is_dynamic=False, is_idle=True)
                idle_win += rng.normal(0.0, 0.015, size=idle_win.shape).astype(np.float32)
                np.save(idle_dir / f"{signer}_idle_{take:02d}.npy", idle_win)


def load_dataset(
    landmarks_dir: Path, feat_cfg: FeatureConfig, allowed_labels: set[str] | None = None
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    X_list: list[np.ndarray] = []
    y_list: list[str] = []
    groups: list[str] = []

    for class_dir in sorted(landmarks_dir.iterdir()):
        if not class_dir.is_dir():
            continue
        label = class_dir.name
        if allowed_labels is not None and label not in allowed_labels and label != IDLE_LABEL:
            continue
        for npy_file in sorted(class_dir.glob("*.npy")):
            arr = np.load(npy_file)
            if arr.ndim != 2 or arr.shape[1] != FRAME_COORD_DIM:
                continue
            X_list.append(build_window_features(arr, feat_cfg))
            y_list.append(label)
            signer = npy_file.stem.split("_")[0] or "unknown"
            groups.append(signer)

    if not X_list:
        raise RuntimeError(f"No valid .npy landmark files found in {landmarks_dir}")

    return np.stack(X_list, axis=0), np.array(y_list), np.array(groups)


def evaluate_per_sign_and_signer(y_true: np.ndarray, y_pred: np.ndarray, groups: np.ndarray) -> dict:
    per_sign = {}
    for lbl in sorted(set(y_true)):
        mask = y_true == lbl
        per_sign[str(lbl)] = round(float(accuracy_score(y_true[mask], y_pred[mask])), 4)

    per_signer = {}
    for grp in sorted(set(groups)):
        mask = groups == grp
        per_signer[str(grp)] = round(float(accuracy_score(y_true[mask], y_pred[mask])), 4)

    return {
        "overall_accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "per_sign": per_sign,
        "per_signer": per_signer,
    }


def write_training_log(log_path: Path, model_name: str, n_samples: int, report: dict) -> None:
    lines = [
        "# SignBridge Training Log",
        "",
        f"- **Timestamp (UTC):** {datetime.now(timezone.utc).isoformat()}",
        f"- **Winning Baseline Model:** `{model_name}`",
        f"- **Total Samples:** {n_samples}",
        f"- **Signer-Independent Overall Accuracy:** {report['overall_accuracy']:.2%}",
        "",
        "## Per-Signer Accuracy",
    ]
    for signer, acc in report["per_signer"].items():
        lines.append(f"- `{signer}`: {acc:.2%}")
    lines.extend(["", "## Per-Sign Accuracy"])
    for sign, acc in report["per_sign"].items():
        lines.append(f"- `{sign}`: {acc:.2%}")
    log_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def train_and_select(
    landmarks_dir: Path,
    bundle_dir: Path,
    log_path: Path,
    feat_cfg: FeatureConfig,
    phase1_only: bool = False,
    vocab_path: Path | None = None,
) -> ModelBundle:
    allowed = None
    if phase1_only and vocab_path and vocab_path.exists():
        with open(vocab_path, "r", encoding="utf-8") as f:
            vocab = json.load(f)
        allowed = {s["id"] for s in vocab["signs"] if s.get("phase") == 1}

    X, y, groups = load_dataset(landmarks_dir, feat_cfg, allowed_labels=allowed)
    unique_groups = set(groups)

    if len(unique_groups) >= 2:
        splitter = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=42)
        train_idx, test_idx = next(splitter.split(X, y, groups))
    else:
        idx = np.arange(len(X))
        split = max(1, int(len(X) * 0.8))
        train_idx, test_idx = idx[:split], idx[split:]

    candidates = {
        "random_forest": RandomForestClassifier(n_estimators=200, random_state=42, n_jobs=-1),
        "svm_rbf": make_pipeline(StandardScaler(), SVC(kernel="rbf", probability=True, random_state=42)),
        "knn_5": make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=3)),
    }

    best_name = ""
    best_est = None
    best_report = {"overall_accuracy": -1.0, "per_sign": {}, "per_signer": {}}

    for name, est in candidates.items():
        est.fit(X[train_idx], y[train_idx])
        preds = est.predict(X[test_idx])
        report = evaluate_per_sign_and_signer(y[test_idx], preds, groups[test_idx])
        if report["overall_accuracy"] > best_report["overall_accuracy"]:
            best_name = name
            best_est = est
            best_report = report

    # Refit winning baseline on full dataset for deployment after recording signer-independent score
    best_est.fit(X, y)
    classes = sorted(set(y.tolist()))
    bundle = ModelBundle(
        estimator=best_est,
        classes=classes,
        feature_config=feat_cfg,
        model_type=best_name,
        metadata={"signer_independent_report": best_report, "samples": int(len(X))},
    )
    bundle.save(bundle_dir)
    write_training_log(log_path, best_name, len(X), best_report)
    return bundle


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SignBridge baseline classifier.")
    parser.add_argument("--bootstrap-if-missing", action="store_true", help="Create initial prototype landmark data if empty")
    parser.add_argument("--phase1-only", action="store_true", help="Train only on the 12 Phase 1 signs + Idle")
    args = parser.parse_args()

    with open(BACKEND_DIR / "config.yaml", "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    vocab_path = BACKEND_DIR / cfg["paths"]["vocabulary_json"]
    landmarks_dir = BACKEND_DIR / cfg["paths"]["landmarks_dir"]
    references_dir = BACKEND_DIR / cfg["paths"]["references_dir"]
    bundle_dir = BACKEND_DIR / cfg["paths"]["active_bundle_dir"]
    log_path = BACKEND_DIR / cfg["paths"]["training_log"]

    if args.bootstrap_if_missing:
        bootstrap_landmarks(vocab_path, landmarks_dir, references_dir)

    rec = cfg["recognition"]
    feat_cfg = FeatureConfig(
        window_size=rec["window_size"],
        include_velocity=rec.get("include_velocity", False),
        max_missing_hand_ratio=rec["max_missing_hand_ratio"],
    )

    bundle = train_and_select(
        landmarks_dir=landmarks_dir,
        bundle_dir=bundle_dir,
        log_path=log_path,
        feat_cfg=feat_cfg,
        phase1_only=args.phase1_only,
        vocab_path=vocab_path,
    )
    print(f"Trained {bundle.model_type} on {len(bundle.classes)} classes -> {bundle_dir}")


if __name__ == "__main__":
    main()
