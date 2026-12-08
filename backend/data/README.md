# SignBridge Data Directory

## What lives here
- `vocabulary.json` — Fixed 25-sign ISL vocabulary, Phase 1/2 tags, categories, validation status, and Learn mode step breakdowns.
- `landmarks/` — Local-only `(30, 126)` wrist-normalised `.npy` landmark sequences (ignored by Git). **Never stores raw video.**
- `references/` — Reference `(30, 126)` `.npy` windows per sign used by Learn mode scoring.
- `store.json` — Local JSON persistence for conversation history, Learn progress (XP, streaks, mastery), and user settings.
- `training_log.md` — Recorded dataset provenance and per-sign / per-signer accuracy.
- `licence_register.md` — Dataset and model licence register.

## Datasets & Licences
- **INCLUDE** (Zenodo record 4010759, Chennai): **CC BY 4.0** open access. Attribution required. Only category ZIPs covering the 25 signs are processed into `(30, 126)` landmarks via `tools/collect.py`.
- **ISLRTC Dictionary** (3rd ed., Feb 2021, New Delhi): Ground-truth reference for validating ISL sign forms.
- **Self-collected Record mode data**: Consent-gated, local-only `.npy` landmark arrays.
- **Future scope (not included / not downloaded):** `iSign` (research-only, gated), `FDMSE-ISL` (request-only), `CISLR`, `ISLTranslate`.
