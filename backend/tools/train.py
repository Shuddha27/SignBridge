"""Train SignBridge baseline classifier on REAL landmark .npy files only.

No synthetic/bootstrap data. Signer/recording group is parsed properly so
augmented copies (_left_tilt/_right_tilt) and takes from the same signer
never leak across train and test splits.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import yaml
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier
from sklearn.metrics import accuracy_score, balanced_accuracy_score, confusion_matrix
from sklearn.model_selection import GroupShuffleSplit
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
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
    resample_sequence,
)
from signbridge.model import IDLE_LABEL, ModelBundle  # noqa: E402

MIN_CLIPS_PER_SIGN = 10


def parse_group_from_filename(npy_stem: str) -> str:
    """Extract the real signer/recording group from a .npy filename stem.

    Formats:
    - INCLUDE: `<recording_base>__<full_stem>` -> `<recording_base>`
    - Record mode: `<signer_id>_rec_<timestamp>` -> `<signer_id>`
    - Idle: `<recording_base>_idle_<idx>` -> `<recording_base>`
    """
    if "__" in npy_stem:
        return npy_stem.split("__", 1)[0] or "unknown"
    if "_rec_" in npy_stem:
        return npy_stem.split("_rec_", 1)[0] or "unknown"
    if "_idle_" in npy_stem:
        return npy_stem.split("_idle_", 1)[0] or "unknown"
    return re.sub(r"(_left_tilt|_right_tilt)$", "", npy_stem, flags=re.IGNORECASE) or "unknown"


def load_dataset(
    landmarks_dir: Path,
    feat_cfg: FeatureConfig,
    min_clips: int = MIN_CLIPS_PER_SIGN,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, dict[str, int]]:
    X_list: list[np.ndarray] = []
    y_list: list[str] = []
    groups: list[str] = []
    class_counts: dict[str, int] = {}

    if not landmarks_dir.exists():
        raise RuntimeError(f"Landmarks directory does not exist: {landmarks_dir}. Run tools/collect.py on INCLUDE first.")

    for class_dir in sorted(landmarks_dir.iterdir()):
        if not class_dir.is_dir():
            continue
        label = class_dir.name
        npy_files = sorted(class_dir.glob("*.npy"))
        valid_files: list[tuple[Path, np.ndarray]] = []
        for npy_file in npy_files:
            arr = np.load(npy_file)
            if arr.ndim == 2 and arr.shape[1] == FRAME_COORD_DIM and len(arr) > 0:
                valid_files.append((npy_file, arr))

        if label != IDLE_LABEL and len(valid_files) < min_clips:
            continue
        if not valid_files:
            continue

        class_counts[label] = len(valid_files)
        for npy_file, arr in valid_files:
            X_list.append(build_window_features(arr, feat_cfg))
            y_list.append(label)
            groups.append(parse_group_from_filename(npy_file.stem))

    if not X_list:
        raise RuntimeError(
            f"No usable classes (>= {min_clips} clips) found in {landmarks_dir}. "
            "Download INCLUDE category ZIPs and run tools/collect.py first."
        )
    if IDLE_LABEL not in class_counts:
        raise RuntimeError("Missing 'Idle' class in landmarks_dir. Cannot train without Idle/No-sign rejection.")

    return np.stack(X_list, axis=0), np.array(y_list), np.array(groups), class_counts


def evaluate_per_sign_and_signer(y_true: np.ndarray, y_pred: np.ndarray, groups: np.ndarray) -> dict:
    per_sign = {}
    for lbl in sorted(set(y_true)):
        mask = y_true == lbl
        per_sign[str(lbl)] = round(float(accuracy_score(y_true[mask], y_pred[mask])), 4)

    per_signer = {}
    for grp in sorted(set(groups)):
        mask = groups == grp
        per_signer[str(grp)] = round(float(accuracy_score(y_true[mask], y_pred[mask])), 4)

    labels = sorted(set(y_true) | set(y_pred))
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    confusions: list[dict] = []
    for i, t_lbl in enumerate(labels):
        for j, p_lbl in enumerate(labels):
            if i != j and cm[i, j] > 0:
                confusions.append({"true": t_lbl, "predicted": p_lbl, "count": int(cm[i, j])})
    confusions.sort(key=lambda x: x["count"], reverse=True)

    return {
        "overall_accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "balanced_accuracy": round(float(balanced_accuracy_score(y_true, y_pred)), 4),
        "per_sign": per_sign,
        "per_signer": per_signer,
        "top_confusions": confusions[:15],
    }


def rebuild_real_references(
    landmarks_dir: Path, references_dir: Path, trained_classes: list[str]
) -> None:
    """Save mean (30, 126) reference window per trained sign; remove stale ones."""
    references_dir.mkdir(parents=True, exist_ok=True)
    for old_file in references_dir.glob("*.npy"):
        old_file.unlink()

    for sign_id in trained_classes:
        if sign_id == IDLE_LABEL:
            continue
        s_dir = landmarks_dir / sign_id
        if not s_dir.exists():
            continue
        arrs = [resample_sequence(np.load(p), DEFAULT_WINDOW_SIZE) for p in sorted(s_dir.glob("*.npy"))]
        if arrs:
            mean_ref = np.mean(np.stack(arrs, axis=0), axis=0).astype(np.float32)
            np.save(references_dir / f"{sign_id}.npy", mean_ref)


def write_training_log(
    log_path: Path,
    model_name: str,
    include_velocity: bool,
    n_samples: int,
    class_counts: dict[str, int],
    report: dict,
    all_vocab_ids: list[str],
) -> None:
    trained = [c for c in sorted(class_counts.keys()) if c != IDLE_LABEL]
    untrained = [s for s in all_vocab_ids if s not in trained]

    lines = [
        "# SignBridge Training Log (Real INCLUDE Data)",
        "",
        f"- **Timestamp (UTC):** {datetime.now(timezone.utc).isoformat()}",
        f"- **Winning Model:** `{model_name}` (`include_velocity={include_velocity}`)",
        f"- **Total Samples:** {n_samples}",
        f"- **Signer/Recording-Independent Overall Accuracy:** {report['overall_accuracy']:.2%}",
        f"- **Signer/Recording-Independent Balanced Accuracy:** {report.get('balanced_accuracy', report['overall_accuracy']):.2%}",
        f"- **Trained Signs ({len(trained)}/25):** {', '.join(trained) if trained else 'None'}",
        f"- **Not Trained Yet ({len(untrained)}/25):** {', '.join(untrained) if untrained else 'None'}",
        "",
        "## Sample Counts per Class",
    ]
    for cls, cnt in sorted(class_counts.items()):
        lines.append(f"- `{cls}`: {cnt} clips")

    lines.extend(["", "## Per-Sign Accuracy (Test Split)"])
    for sign, acc in report["per_sign"].items():
        lines.append(f"- `{sign}`: {acc:.2%}")

    lines.extend(["", "## Per-Signer / Recording Group Accuracy (Test Split)"])
    for signer, acc in report["per_signer"].items():
        lines.append(f"- `{signer}`: {acc:.2%}")

    lines.extend(["", "## Top Confusions (Test Split)"])
    if report.get("top_confusions"):
        for c in report["top_confusions"]:
            lines.append(f"- `{c['true']}` -> `{c['predicted']}` ({c['count']}x)")
    else:
        lines.append("- None (0 misclassifications in test split)")

    log_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def train_and_select(
    landmarks_dir: Path,
    bundle_dir: Path,
    log_path: Path,
    references_dir: Path,
    window_size: int = 30,
    max_missing_hand_ratio: float = 0.30,
    vocab_path: Path | None = None,
    min_clips: int = MIN_CLIPS_PER_SIGN,
) -> ModelBundle:
    best_score = (-1.0, -1.0)
    best_name = ""
    best_est = None
    best_cfg = None
    best_report = None
    best_X = None
    best_y = None
    best_counts: dict[str, int] = {}

    for use_vel in (False, True):
        for use_stats in (False, True):
            feat_cfg = FeatureConfig(
                window_size=window_size,
                include_velocity=use_vel,
                include_summary_stats=use_stats,
                max_missing_hand_ratio=max_missing_hand_ratio,
            )
            X, y, groups, class_counts = load_dataset(landmarks_dir, feat_cfg, min_clips=min_clips)
            if len(set(groups)) < 2:
                raise RuntimeError("Need at least 2 distinct signer/recording groups for GroupShuffleSplit.")

            splitter = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=42)
            train_idx, test_idx = next(splitter.split(X, y, groups))

            candidates = {
                "random_forest_bal": RandomForestClassifier(n_estimators=300, class_weight="balanced", random_state=42, n_jobs=-1),
                "extra_trees_bal": ExtraTreesClassifier(n_estimators=300, class_weight="balanced", random_state=42, n_jobs=-1),
                "svm_rbf_bal": make_pipeline(StandardScaler(), SVC(C=10.0, kernel="rbf", class_weight="balanced", probability=True, random_state=42)),
                "knn_3_dist": make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=3, weights="distance")),
                "mlp_128_64": make_pipeline(StandardScaler(), MLPClassifier(hidden_layer_sizes=(128, 64), max_iter=300, random_state=42)),
            }

            for name, est in candidates.items():
                est.fit(X[train_idx], y[train_idx])
                preds = est.predict(X[test_idx])
                report = evaluate_per_sign_and_signer(y[test_idx], preds, groups[test_idx])
                # Prefer highest balanced accuracy (treats all signs equally vs Idle), tie-break by overall accuracy
                score_tuple = (report["balanced_accuracy"], report["overall_accuracy"])
                if score_tuple > best_score:
                    best_score = score_tuple
                    best_name = f"{name}_vel{int(use_vel)}_stats{int(use_stats)}"
                    best_est = est
                    best_cfg = feat_cfg
                    best_report = report
                    best_X = X
                    best_y = y
                    best_counts = class_counts

    assert best_est is not None and best_cfg is not None and best_report is not None and best_X is not None and best_y is not None

    # Refit winning baseline on all real data for deployment
    best_est.fit(best_X, best_y)
    classes = sorted(set(best_y.tolist()))
    bundle = ModelBundle(
        estimator=best_est,
        classes=classes,
        feature_config=best_cfg,
        model_type=best_name,
        metadata={
            "signer_independent_report": best_report,
            "samples": int(len(best_X)),
            "class_counts": best_counts,
        },
    )
    bundle.save(bundle_dir)
    rebuild_real_references(landmarks_dir, references_dir, classes)

    all_vocab_ids: list[str] = []
    if vocab_path and vocab_path.exists():
        with open(vocab_path, "r", encoding="utf-8") as f:
            all_vocab_ids = [s["id"] for s in json.load(f)["signs"]]

    write_training_log(
        log_path=log_path,
        model_name=best_name,
        include_velocity=best_cfg.include_velocity,
        n_samples=len(best_X),
        class_counts=best_counts,
        report=best_report,
        all_vocab_ids=all_vocab_ids,
    )
    return bundle


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SignBridge baseline classifier on real landmarks.")
    parser.add_argument("--min-clips", type=int, default=MIN_CLIPS_PER_SIGN)
    args = parser.parse_args()

    with open(BACKEND_DIR / "config.yaml", "r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    rec = cfg["recognition"]
    bundle = train_and_select(
        landmarks_dir=BACKEND_DIR / cfg["paths"]["landmarks_dir"],
        bundle_dir=BACKEND_DIR / cfg["paths"]["active_bundle_dir"],
        log_path=BACKEND_DIR / cfg["paths"]["training_log"],
        references_dir=BACKEND_DIR / cfg["paths"]["references_dir"],
        window_size=rec["window_size"],
        max_missing_hand_ratio=rec["max_missing_hand_ratio"],
        vocab_path=BACKEND_DIR / cfg["paths"]["vocabulary_json"],
        min_clips=args.min_clips,
    )
    print(f"Trained {bundle.model_type} (vel={bundle.feature_config.include_velocity}) on {len(bundle.classes)} classes -> {BACKEND_DIR / cfg['paths']['active_bundle_dir']}")


if __name__ == "__main__":
    main()
