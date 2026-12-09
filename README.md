# SignBridge — Offline-First Indian Sign Language (ISL) Assistant

**“Hands speak. Everyone understands.”**

SignBridge lets a Deaf signer communicate essential ISL words at an Indian hospital desk, bank counter, college office, or government service counter — with a Confirm-mode safety net so the app never speaks an unconfirmed word — and lets hearing people learn those signs by doing, with instant feedback.

---

## Three Modes

1. **Translate (`sign → text → speech`)**: Live webcam → MediaPipe Hand Landmarker (Tasks API, `VIDEO` mode with `IMAGE` fallback) → wrist-normalised `(30, 126)` sliding window → scikit-learn classifier + `Idle` rejection + stability filter (`confidence ≥ 0.80`, `K = 5` windows) → Confirm-mode sentence builder → offline `pyttsx3` speech + hearing partner large-text reply & conversation log.
2. **Speech-to-Sign (`speech → sign`)**: Browser Web Speech API microphone or offline typed input (English / Hindi) → sequential ISL sign GIF strip with playback speed (`0.5×`, `1×`, `1.5×`) and letter-by-letter fingerspelling fallback for unknown words.
3. **Learn**: Interactive 25-sign curriculum with **Trained** / **Not trained yet** badges. Every sign has **Watch** (demo + step breakdown + speed + mirror), **Practise** (live 0–100% score ring & per-part feedback, enabled for trained signs), **Quiz**, and **Mastered** (+10/+20 XP, streak, daily goal), plus **Record Mode** for consent-gated `(30, 126)` landmark collection.

---

## Current Model (`v0.2.0` — Real INCLUDE Data)
- **Model:** `extra_trees_bal_vel1_stats0` (`ExtraTreesClassifier`, `class_weight="balanced"`, `include_velocity=True`, 590 real windows)
- **Signer/Recording-Independent Overall Accuracy:** **96.67%** (Balanced Accuracy: **89.70%**)
- **Per-Sign Test Accuracy:** `Idle` 100%, `hello` 100%, `thank_you` 100%, `hospital` 100%, `medicine` 100%, `i` 100%, `you` 100%, `family` 100%, `sick` 100%, `doctor` 66.67%, `friend` 20.00% (see [training_log.md](backend/data/training_log.md))
- **Trained Signs (10/25 — all INCLUDE-covered signs):** `doctor`, `family`, `friend`, `hello`, `hospital`, `i`, `medicine`, `sick`, `thank_you`, `you`
- **Not Trained Yet (15/25):** `goodbye`, `please`, `sorry`, `yes`, `no`, `help`, `emergency`, `need`, `where`, `what`, `water`, `food`, `washroom`, `home`, `pain`

## INCLUDE Dataset Coverage (Verified Against Zenodo `4010759`)

| SignBridge ID | Sign | INCLUDE Folder | Category | Clips in INCLUDE | Status |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `hello` | Hello | `48. Hello` | Greetings | 21 | Covered |
| `thank_you` | Thank You | `55. Thank you` | Greetings | 21 | Covered |
| `i` | I | `40. I` | Pronouns | 21 | Covered |
| `you` | You | `41. you` | Pronouns | 21 | Covered |
| `medicine` | Medicine | `3. Medicine` | Society | 14 | Covered |
| `doctor` | Doctor | `87. Doctor` | Jobs | 14 | Covered |
| `hospital` | Hospital | `30. Hospital` | Places | 20 | Covered |
| `sick` | Sick | `98. sick` | Adjectives | 21 | Covered |
| `friend` | Friend | `81. Friend` | People | 20 | Covered |
| `family` | Family | `68. Family` | People | 17 | Covered |
| `goodbye`, `please`, `sorry`, `yes`, `no`, `help`, `emergency`, `need`, `where`, `what`, `water`, `food`, `washroom`, `home`, `pain` | *(15 signs)* | — | — | 0 | Not in INCLUDE (shown as **Not trained yet** until recorded in Record Mode) |

---

## One-Time Setup & One-Command Run

### Prerequisites
- **Python 3.11** (64-bit, `3.10–3.12`)
- **Node.js 20+** and **npm**

### Windows
```bat
setup.bat
run.bat
```

### Linux / macOS
```bash
chmod +x setup.sh run.sh
./setup.sh
./run.sh
```

Then open **http://127.0.0.1:5174/** (FastAPI backend runs on `http://127.0.0.1:8000`).

---

## Training on INCLUDE & Self-Collected Data

1. Download only the needed category ZIPs from **INCLUDE** (Zenodo record `4010759`) into `backend/data/include_cache/`.
2. Extract `(30, 126)` wrist-normalised landmark windows and real `Idle` windows (never raw video):
   ```bash
   python backend/tools/collect.py --include-dir backend/data/include_cache
   ```
3. Train and evaluate with a genuine signer/recording-independent `GroupShuffleSplit` (writes `backend/data/training_log.md` and saves `backend/models/bundles/v0.2.0/`):
   ```bash
   python backend/tools/train.py
   python backend/tools/evaluate.py
   ```

---

## Pinned Backend Stack (`backend/requirements.txt`)
- `fastapi==0.115.6`, `uvicorn[standard]==0.32.1`, `websockets==13.1`
- `mediapipe>=0.10.14,<0.10.30`, `protobuf==4.25.9` (MediaPipe Tasks API only — never legacy `mp.solutions`)
- `numpy==1.26.4`, `opencv-python==4.10.0.84`, `scikit-learn==1.5.2`, `pyttsx3==2.98`, `pyyaml==6.0.2`

---

## Licences & Attribution
- **INCLUDE Dataset** (Sridhar et al., ACM MM 2020; Zenodo record `4010759`, Chennai): Licensed under **CC BY 4.0** (open access, attribution required).
- **ISLRTC Dictionary** (3rd ed., Feb 2021, New Delhi): Ground-truth reference for ISL sign forms.
- **Future Data Sources (not included in this build):** `iSign` (research-only, gated), `FDMSE-ISL` (request-only), `CISLR`, `ISLTranslate`.

---

## Honest Limits
- Recognises **only trained signs** in the active bundle — untrained signs are marked **Not trained yet** and excluded from prediction and Learn scoring.
- Does **not** model ISL grammar or non-manual markers (facial expressions, mouth patterns) in this release.
- ISL signs vary across Indian regions and Deaf schools; always review and confirm words before speaking.
