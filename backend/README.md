# SignBridge Python ML Backend (Phase B)

This folder holds the pinned Python 3.11 environment for fast, offline CPU inference:
- **MediaPipe Tasks API (`HandLandmarker`)** — 21 landmarks × 2 hands (126 values/frame)
- **30-frame sliding window** + **scikit-learn (Random Forest / SVM / KNN)** (`< 50 ms` inference)
- **Offline TTS (`pyttsx3`)** & **SQLite** local storage

## Setup (When Ready for Model Training)
1. Install **Python 3.11** (64-bit).
2. Create virtual environment & install pinned dependencies:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
3. Download `hand_landmarker.task` (~7.8 MB) from Google MediaPipe Models into `backend/models/hand_landmarker.task`.
4. Run data collection (`tools/collect_data.py`), train (`tools/train.py`), and start the Flask API on `127.0.0.1:5000`.
