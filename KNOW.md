# SignBridge — Beginner-Friendly Knowledge Base (`KNOW.md`)

> **Rule for this file:** Append-only. Never delete previous entries — only add new dated sections as we build, fix, or deploy new things.

---

## 1. The Big Picture (How SignBridge Works in Plain English)

SignBridge has **two halves** running on your laptop:
1. **Frontend (`frontend/`) — What you see in the browser (`http://127.0.0.1:5174/`)**
   - Built with **React + TypeScript + Tailwind CSS + Vite**.
   - Opens your webcam, draws the UI (Home, Translate, Speech-to-Sign, Learn, History, Settings), and sends webcam snapshots to the backend.
2. **Backend (`backend/`) — The brain running in Python (`http://127.0.0.1:8000`)**
   - Built with **FastAPI + Uvicorn + OpenCV + MediaPipe + scikit-learn + pyttsx3**.
   - Receives webcam snapshots over a **WebSocket** (a fast, live two-way pipe), finds your hand joints, predicts the sign, and speaks confirmed sentences offline.

---

## 2. How OpenCV + MediaPipe Hand Detection Works (From Zero)

Many beginners think "OpenCV + my dataset" is one single thing. Actually, there are **two completely separate stages**:

### Stage A: Hand Detection (Finds your 21 hand dots — does NOT use your sign dataset)
1. **Browser (`Camera.tsx`)** captures a snapshot from your webcam ~15 times per second (`480×360` JPEG) and sends it to `ws://127.0.0.1:8000/ws/translate`.
2. **OpenCV (`cv2.imdecode` + `cv2.cvtColor`)** decodes that JPEG into an image array in memory and converts colours from BGR (OpenCV's format) to RGB (MediaPipe's format).
3. **MediaPipe `HandLandmarker` (`hand_landmarker.task`)** is a pre-trained model by Google. It looks at the RGB image and finds **21 3D points (landmarks)** on each hand (wrist, knuckles, fingertips).
4. **Why might my hand NOT be detected well?**
   - **Not a dataset problem!** Stage A is Google's pre-trained hand finder.
   - Poor hand detection happens because of:
     - **Low light or backlighting** (window/lamp behind you makes your hand a dark silhouette).
     - **Hand too close or cut off at the edge** of the camera frame (keep your whole hand + wrist inside the frame, ~40–70 cm from the webcam).
     - **Fast motion blur** on a 720p laptop webcam (sign clearly and steadily).
     - **Confidence threshold in `backend/config.yaml`** (`min_hand_detection_confidence: 0.5`). Lowering it to `0.35–0.4` helps in dim rooms.

### Stage B: Sign Recognition (Turns 30 frames of dots into a word — THIS uses your dataset)
1. **Wrist-normalisation (`backend/signbridge/features.py`)**: Subtracts the wrist position and scales by hand size so your sign looks the same whether you sit close or far. Packs 2 hands × 21 points × 3 coords = **126 numbers per frame**.
2. **Sliding Window**: Collects **30 frames in a row** (`30 × 126 = 3,780` numbers) so movement signs (like *Hello*, *Water*, *Help*) are captured.
3. **Classifier (`backend/models/bundles/v0.1.0/model.pkl`)**: A **scikit-learn Random Forest** predicts which of the 25 signs (or `Idle`) matches those 30 frames.
   - **Important:** Right now `model.pkl` is a **bootstrapped starter model** trained on synthetic numbers. To make it recognise *your* real hands accurately, record 3–5 takes per sign in **Learn → Record Mode** and click **Retrain Model Now** (or run `tools/collect.py` on the INCLUDE dataset).
4. **Safety Net (`StabilityFilter` + Confirm Mode)**: A word is only offered if confidence ≥ `0.80` for **5 consecutive windows** (`K = 5`), and in **Confirm mode** (default) it waits for you to tap **Confirm** (or press `Enter`) before **pyttsx3** speaks it aloud offline.

---

## 3. Full Implementation & Deployment Plan

### Phase 1 — Local Demo Ready (For Your Faculty Advisor)
- [x] FastAPI + OpenCV + MediaPipe Tasks `HandLandmarker` (`IMAGE` mode)
- [x] 25-sign ISL vocabulary (`backend/data/vocabulary.json`) + offline GIFs (`frontend/public/signs/` & `learn/`)
- [x] All 3 modes: **Translate**, **Speech-to-Sign** (with fingerspelling), **Learn** (Watch → Practise → Quiz → Mastered) + **Record Mode**
- [x] One-click **Retrain Model Now** (`POST /api/model/retrain`)
- [x] `setup.bat` & `run.bat` one-command launch + `pytest` (12/12 passing)
- [ ] **Your 5-minute action:** Record 3–5 real takes per Phase 1 sign in **Learn → Record Mode** → click **Retrain Model Now** → test live!

### Phase 2 — Real Dataset Accuracy (Post-Demo)
- Download category ZIPs from **INCLUDE** (Zenodo `4010759`, CC BY 4.0).
- Run `python backend/tools/collect.py --include-dir <folder>` to extract `(30, 126)` `.npy` landmark clips.
- Run `python backend/tools/train.py` and `python backend/tools/evaluate.py` to log signer-independent per-sign accuracy in `backend/data/training_log.md`.

### Phase 3 — Online Deployment Architecture (Vercel + Docker + Supabase)
- **Frontend → Vercel:** Deploy `frontend/` (`npm run build` → `dist/`). Set `VITE_API_URL` and `VITE_WS_URL` pointing to the backend URL.
- **Backend → Render / Railway / Hugging Face Spaces (Docker):** Deploy using `Dockerfile` (Vercel serverless cannot run OpenCV/MediaPipe/WebSockets). Browser `speechSynthesis` acts as TTS on remote devices.
- **Database & Media Library → Supabase:**
  - **Supabase Postgres:** Tables for `history_sessions`, `learn_progress`, `user_settings`, and `vocabulary`.
  - **Supabase Storage:** Buckets for `sign-media` (GIFs/videos) and `landmark-takes` (`.npy` files).

---

## 4. Append-Only Activity Log

### 2026-12-09 — Full SignBridge Build, UI/Dark-Theme Fixes, Live Retrain & `KNOW.md`
- Replaced initial Flask scaffold with **FastAPI + Uvicorn + WebSockets** (`/ws/translate`, `/ws/learn/{sign_id}`, `/ws/record`) and **MediaPipe Tasks `HandLandmarker`** (`IMAGE` mode).
- Built all 7 frontend screens in **React + TypeScript + Tailwind CSS** with light/dark theme tokens (`#FAFAF7` / `#0F1222`, `#4F46E5` / `#818CF8`), 1-click theme toggle in `Nav.tsx`, `ErrorBoundary`, `/logo.jpg` fallback, and bundled offline `vocabulary.json`.
- Generated 25 sign GIFs, 25 learn GIFs, and 26 A–Z fingerspelling GIFs in `frontend/public/`.
- Fixed `setup.bat` (rejects Windows Store Python stub) and `run.bat` (clears ports `5174`/`8000` and avoids nested quote bugs).
- Added `POST /api/model/retrain` + **"Retrain Model Now"** button in Record Mode, plus `VITE_API_URL` / `VITE_WS_URL` support for future Vercel + Docker deployment.
- Upgraded `Camera.tsx` capture frame size from `320×240` (`0.7`) to `480×360` (`0.8`) for clearer OpenCV/MediaPipe hand landmark detection.

### 2026-12-09 (v0.2.0) — Real INCLUDE Training, Hand-Detection Alignment & UI Polish
- **Real Dataset (`backend/tools/collect.py`):** Verified all 25 signs against the actual INCLUDE 263-word list (Zenodo `4010759`, CC BY 4.0). 10 signs exist in INCLUDE; 15 do not. Downloaded real `.MOV` clips via HTTP Range requests for `48. Hello` (21/21 kept) and `55. Thank you` (18/18 kept) plus 79 real `Idle` rest/no-hand windows. Fixed `collect.py` to instantiate `VIDEO`-mode landmarkers per clip so timestamps never collide.
- **Real Training & Evaluation (`backend/tools/train.py`):** Deleted synthetic `bootstrap_landmarks()` and `--bootstrap-if-missing`. Fixed `load_dataset()` group parsing so `_left_tilt`/`_right_tilt` and recording IDs stay grouped in `GroupShuffleSplit(test_size=0.25, random_state=42)`. Trained `models/bundles/v0.2.0/` (`random_forest`, `include_velocity=False`): **96.67%** overall signer/recording-independent accuracy (`Idle`: 100.00%, `hello`: 85.71%, `thank_you`: 100.00%; 118 total samples). Rebuilt `backend/data/references/` from real mean windows only.
- **Hand Detection Alignment & Performance (`Camera.tsx`, `Translate.tsx`, `app.py`, `config.yaml`):**
  - Lowered `min_hand_detection_confidence` & `min_hand_presence_confidence` to `0.35` (with a `0.30–0.60` slider in Settings).
  - Switched `<video>` to `object-contain` and mapped overlay landmarks using `getBoundingClientRect()` + `videoWidth`/`videoHeight` with native-aspect capture (`long edge 640px`, JPEG `0.85`).
  - Drew landmarks directly on the canvas via `CameraHandle` ref (`radius = max(4, cw * 0.008)`, `#818CF8` skeleton, `#F59E0B` joints) with stale-frame dropping, eliminating React per-frame re-render lag.
  - Enabled MediaPipe `VIDEO` mode per WebSocket session (with `IMAGE` fallback), added `no_hands > 2s` lighting/distance hint, live diagnostics line (`Hand · FPS · latency ms · buffer x/30`), and fixed `landmarker_missing` status.
  - Verified `/ws/translate` on real INCLUDE clips: `Hello` (`avg_lat=91.0ms`, `max_conf=0.98`, `9.6 FPS`) and `Thank You` (`avg_lat=89.6ms`, `max_conf=0.99`, `9.6 FPS`).
- **UI Polish:** Added Home live stats from `/api/health`, `Trained` / `Not trained yet` badges in Learn (disabling Practice/Camera Quiz on untrained signs), fixed `logo.jpg` usage, and removed dead assets + unused `react-router-dom`.
