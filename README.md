# SignBridge — Offline-First Indian Sign Language (ISL) Assistant

**“Hands speak. Everyone understands.”**

SignBridge lets a Deaf signer communicate 25 essential ISL words at an Indian hospital desk, bank counter, college office, or government service counter — with a Confirm-mode safety net so the app never speaks an unconfirmed word — and lets hearing people learn those signs by doing, with instant feedback.

> **Logo Notice:** `frontend/public/logo.png` is not present in the repository. SignBridge currently renders the clean Inter 700 indigo text wordmark (`SignBridge`) as a temporary stand-in. Place your `logo.png` at `frontend/public/logo.png` to display it in the sidebar (32px) and Home screen (96px).

---

## Three Modes

1. **Translate (`sign → text → speech`)**: Live webcam → MediaPipe Hand Landmarker (Tasks API, `IMAGE` mode) → wrist-normalised `(30, 126)` sliding window → scikit-learn classifier + `Idle` rejection + stability filter (`confidence ≥ 0.80`, `K = 5` windows) → Confirm-mode sentence builder → offline `pyttsx3` speech + hearing partner large-text reply & conversation log.
2. **Speech-to-Sign (`speech → sign`)**: Browser Web Speech API microphone or offline typed input (English / Hindi) → sequential ISL sign GIF strip with playback speed (`0.5×`, `1×`, `1.5×`) and letter-by-letter fingerspelling fallback for unknown words.
3. **Learn**: Interactive 25-sign curriculum (12 Phase 1 signs first, unlocking the remaining 13) with 4 steps per lesson: **Watch → Practise (live 0–100% score ring & per-part feedback) → Quiz (video MCQ + live camera) → Mastered** (+10/+20 XP, streak, daily goal) plus **Record Mode** for consent-gated `(30, 126)` landmark collection.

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

### Optional Single-Container Docker Run
```bash
docker build -t signbridge .
docker run -p 8000:8000 signbridge
```

---

## Retraining on INCLUDE & Self-Collected Data

1. Download only the needed category ZIPs from **INCLUDE** (Zenodo record `4010759`) into a local folder.
2. Extract `(30, 126)` wrist-normalised landmark windows (never raw video):
   ```bash
   python backend/tools/collect.py --include-dir /path/to/include_clips
   ```
3. Train and evaluate with a signer-independent split (writes `backend/data/training_log.md`):
   ```bash
   python backend/tools/train.py
   python backend/tools/evaluate.py
   ```
   *(If no dataset is present yet, `setup.sh` / `setup.bat` runs `python tools/train.py --bootstrap-if-missing` to generate initial prototype landmark windows and train the baseline so the app works out of the box.)*

---

## Pinned Backend Stack (`backend/requirements.txt`)
- `fastapi==0.115.6`, `uvicorn[standard]==0.32.1`, `websockets==13.1`
- `mediapipe>=0.10.14,<0.10.30`, `protobuf==4.25.9` (MediaPipe Tasks API only — never legacy `mp.solutions`)
- `numpy==1.26.4`, `opencv-python==4.10.0.84`, `scikit-learn==1.5.2`, `pyttsx3==2.98`, `pyyaml==6.0.2`

---

## File Structure

```text
.
├── README.md
├── run.sh / run.bat
├── setup.sh / setup.bat
├── Dockerfile
├── .gitignore
├── backend/
│   ├── app.py
│   ├── config.yaml
│   ├── requirements.txt
│   ├── signbridge/
│   │   ├── __init__.py
│   │   ├── landmarks.py
│   │   ├── features.py
│   │   ├── model.py
│   │   ├── sentence.py
│   │   ├── tts.py
│   │   ├── learn.py
│   │   └── store.py
│   ├── tools/
│   │   ├── collect.py
│   │   ├── train.py
│   │   ├── record.py
│   │   └── evaluate.py
│   ├── data/
│   │   ├── vocabulary.json
│   │   ├── licence_register.md
│   │   └── README.md
│   └── tests/
│       ├── test_landmarks.py
│       ├── test_model.py
│       ├── test_sentence.py
│       └── test_api.py
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── index.html
    ├── public/
    │   ├── learn/        # 25 reference GIFs
    │   └── signs/        # 25 word GIFs + alpha/ (a-z fingerspelling GIFs)
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── lib/          # api.ts, ws.ts, types.ts
        ├── components/   # Camera.tsx, SentenceBar.tsx, PredictionChips.tsx, SignCard.tsx, ScoreRing.tsx, Nav.tsx
        ├── pages/        # Home.tsx, Translate.tsx, SpeechToSign.tsx, Learn.tsx, Lesson.tsx, History.tsx, Settings.tsx
        └── i18n/         # en.json, hi.json
```

---

## Licences & Attribution
- **INCLUDE Dataset** (Zenodo record 4010759, Chennai): Licensed under **CC BY 4.0** (attribution required).
- **ISLRTC Dictionary** (3rd ed., Feb 2021, New Delhi): Ground-truth reference for ISL sign forms.
- **Future Data Sources (not included in this build):** `iSign` (research-only, gated), `FDMSE-ISL` (request-only), `CISLR`, `ISLTranslate`.

---

## Honest Limits
- Recognises **only the fixed 25-sign vocabulary** — does not translate fluent ISL.
- Does **not** model ISL grammar or non-manual markers (facial expressions, mouth patterns) in this release.
- ISL signs vary across Indian regions and Deaf schools; always review and confirm words before speaking.

## Future Ideas
- Phase 2: Add MediaPipe Pose Landmarker to capture upper-body & face-relative sign locations.
- Regional dialect packs and LSTM/GRU comparison once multi-signer INCLUDE + self-collected data is trained.
