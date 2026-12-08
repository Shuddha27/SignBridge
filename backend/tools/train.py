"""Reproducible signer-independent model training (FR-TRN-04, FR-TRN-05, FR-TRN-08)."""

from __future__ import annotations

import argparse
import hashlib
from pathlib import Path

import numpy as np
import pandas as pd
import yaml
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit

from signbridge.classifier import ModelBundle, create_sklearn_classifier
from signbridge.features import FeatureConfig, build_window_features

BASE_DIR = Path(__file__).resolve().parent.parent


def load_dataset(manifest_path: Path, feat_cfg: FeatureConfig):
    df = pd.read_csv(manifest_path)
    df = df[df["quality_flag"] == "ok"].reset_index(drop=True)

    X_list, y_list, groups = [], [], []
    for _, row in df.iterrows():
        seq = np.load(BASE_DIR / row["file_path"])
        X_list.append(build_window_features(seq, feat_cfg))
        y_list.append(row["label"])
        groups.append(row["signer_id"])

    labels = sorted(set(y_list))
    label_to_idx = {lbl: i for i, lbl in enumerate(labels)}
    idx_to_label = {i: lbl for lbl, i in label_to_idx.items()}
    X = np.stack(X_list, axis=0)
    y = np.array([label_to_idx[lbl] for lbl in y_list], dtype=np.int64)
    return X, y, np.array(groups), idx_to_label


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SignBridge baseline classifier.")
    parser.add_argument("--version", default="v0.1.0", help="Output bundle version")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    cfg = yaml.safe_load((BASE_DIR / "config.yaml").read_text(encoding="utf-8"))
    manifest_path = BASE_DIR / cfg["paths"]["manifest_csv"]
    feat_cfg = FeatureConfig(window_size=cfg["recognition"]["window_size"])

    X, y, groups, idx_to_label = load_dataset(manifest_path, feat_cfg)
    unique_signers = len(set(groups))
    if unique_signers < 3:
        raise ValueError(f"Need at least 3 distinct signers for signer-independent split (found {unique_signers}).")

    gss = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=args.seed)
    train_idx, test_idx = next(gss.split(X, y, groups))
    X_train, y_train, g_train = X[train_idx], y[train_idx], groups[train_idx]
    X_test, y_test = X[test_idx], y[test_idx]

    gkf = GroupKFold(n_splits=min(4, len(set(g_train))))
    best_kind, best_cv_f1 = "rf", -1.0
    for kind in ["rf", "svm", "knn"]:
        scores = []
        for tr, va in gkf.split(X_train, y_train, g_train):
            clf = create_sklearn_classifier(kind, random_state=args.seed)
            clf.fit(X_train[tr], y_train[tr])
            preds = clf.predict(X_train[va])
            scores.append(f1_score(y_train[va], preds, average="macro"))
        mean_f1 = float(np.mean(scores))
        print(f"CV ({kind}): macro-F1 = {mean_f1:.4f}")
        if mean_f1 > best_cv_f1:
            best_cv_f1 = mean_f1
            best_kind = kind

    winner = create_sklearn_classifier(best_kind, random_state=args.seed)
    winner.fit(X_train, y_train)
    test_preds = winner.predict(X_test)
    metrics = {
        "classifier": best_kind,
        "cv_macro_f1": best_cv_f1,
        "test_accuracy": float(accuracy_score(y_test, test_preds)),
        "test_macro_f1": float(f1_score(y_test, test_preds, average="macro")),
        "seed": args.seed,
    }
    manifest_hash = hashlib.sha256(manifest_path.read_bytes()).hexdigest()
    bundle = ModelBundle(
        version=args.version,
        model=winner,
        label_map=idx_to_label,
        feature_config=feat_cfg,
        metrics=metrics,
    )
    out_dir = BASE_DIR / "models" / "bundles" / args.version
    bundle.save(out_dir, manifest_hash)
    print(f"Saved bundle {args.version} ({best_kind}) -> {out_dir} | Metrics: {metrics}")


if __name__ == "__main__":
    main()
