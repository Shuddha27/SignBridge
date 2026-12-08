# SignBridge — Product Requirements Document (PRD) — Merged & Corrected

**Product:** SignBridge — AI-Powered Indian Sign Language (ISL) to Text and Speech Translator
**Focus:** Indian Sign Language (ISL), for use in India
**Source document:** Software Requirements Specification (SRS) v1.0, Draft for review, 26 November 2026
**PRD version:** 2.0 (merged) — 2 December 2026
**Product type:** Locally-run web application (Python backend, browser front end) for Windows / Linux / macOS
**Team / Institution / Guide:** To be filled (see SRS Appendix A, item 8)

> SignBridge is an assistive aid and not a replacement for qualified human ISL interpreters.

> [!NOTE]
> This v2.0 merges two earlier PRDs: (1) the detailed SRS-based PRD with the full API, SQLite schema and 14 ranked repos, and (2) a second PRD that was stronger on datasets and extra repos (CISLR, iSign, ISLTranslate, SignLink, sign2text-opencv-tf, aju22). Every factual claim that conflicted between them was re-checked. The corrections are listed in Appendix A — no claim from either draft was carried over unverified.
>
> SRS PDF pages 3–4 are scanned images and could not be text-extracted. This PRD is built from the other 28 readable pages of the SRS plus web and GitHub research verified on 1–2 December 2026. Where a fact still could not be verified from its primary source, it is flagged as **unresolved** in the text, not presented as fact.

## Table of contents

- 1. Overview
- 2. Why India, why now — the Indian context
- 3. Problem, users and objectives
- 4. Scope
- 5. Vocabulary — 25 signs
- 6. Product modules and must-have requirements
- 7. Architecture, stack, API and data
- 8. Datasets — INCLUDE, CISLR, FDMSE-ISL, ISLTranslate, iSign and ISLRTC
- 9. GitHub repos you can use
- 10. Non-functional requirements and acceptance criteria
- 11. Risks and open issues
- 12. Build steps — complete step-by-step plan (last section)
- Appendix A. Corrections applied in this merged version
- Appendix B. Sources

---

## 1. Overview

SignBridge recognises a defined vocabulary of Indian Sign Language signs from an ordinary laptop or PC webcam, converts them into text, lets the user build and correct a sentence, and optionally speaks the sentence aloud using offline text-to-speech.

A hearing communication partner can type a reply that is shown in large, high-contrast text. A Learn module offers reference demonstrations, practice and quizzes for the supported signs.

The first release deliberately targets a small, validated vocabulary. It does not claim to translate sign language fluently, and it does not model ISL grammar or non-manual markers.

**One-line pitch:** Let a Deaf signer say 25 essential words at an Indian hospital, bank, college office or government service counter — with a safety net so the app never speaks a wrong word unconfirmed.

### 1.1 How it works — the pipeline

1. **Webcam frame capture** — the browser captures frames and sends them to the local Python backend.
2. **Hand and pose landmark detection** — MediaPipe Hand Landmarker (Tasks API) returns 21 landmarks per hand, up to two hands. Pose landmarks are added in Phase 2.
3. **Normalisation and feature extraction** — landmarks are normalised relative to the wrist and scaled by hand or shoulder size, so features do not depend on position or distance from the camera.
4. **Sliding window buffer** — a fixed window of 30 consecutive frames (default, configurable) is assembled, including velocity features for dynamic signs.
5. **Classifier** — scikit-learn baseline (Random Forest / SVM / KNN) on flattened windows first; LSTM / GRU / 1D-CNN only if it beats the baseline.
6. **Confidence and stability filter** — a word is offered only if confidence is at or above the threshold (default 0.80) and the same label is stable for K consecutive windows (default 5). Otherwise the system shows "Not sure". An Idle / No-sign class rejects rest poses and non-sign movement.
7. **Sentence builder** — the accepted word is shown as pending in Confirm mode (default) or added immediately in Auto mode. The user can confirm, delete, clear, undo and replace words.
8. **Text display and conversation log** — confirmed sentences and partner replies are shown together with timestamps.
9. **Speech output** — offline voice speaks only confirmed text.

### 1.2 Why a window of frames, not a single frame

Most everyday ISL words are dynamic — they depend on movement and on where the hands are relative to the face and body. A classifier fed a single frame cannot separate such signs. SignBridge therefore classifies a sliding window of normalised landmark features (default 30 frames), which also lets a simple scikit-learn baseline work on dynamic signs.

### 1.3 Key design decisions

| # | Decision | Rationale |
| --- | --- | --- |
| D1 | Use MediaPipe Tasks HandLandmarker, and PoseLandmarker in Phase 2 | Avoids training a detector; 21 landmarks per hand. The legacy `mp.solutions` API is no longer maintained. |
| D2 | Classify windows of normalised landmarks, not single frames | Most ISL words are dynamic; location relative to face and body matters. |
| D3 | Start with scikit-learn baselines; add LSTM / GRU / 1D-CNN only if needed | Fast to train and debug; the baseline sets the benchmark any deep model must beat. |
| D4 | Compute landmarks in one place with one code path for training and live use | Prevents train/serve skew. MediaPipe JavaScript and Python may differ slightly. |
| D5 | Add an Idle / No-sign class plus confidence and stability filter | A closed-set classifier otherwise forces a vocabulary label onto any movement. |
| D6 | Confirm mode by default; speak only confirmed text | A wrong spoken word in a hospital or office could cause harm. |
| D7 | Process locally; store only landmarks, and only with consent | Privacy and data minimisation; works offline. |
| D8 | Flask with plain HTML / CSS / JavaScript for the first release | Lower complexity for a student team; React can be adopted later. |
| D9 | Text-to-speech through pyttsx3, with Web Speech API as an alternative | Offline operation; Hindi depends on installed voices. |


---

## 2. Why India, why now — the Indian context

SignBridge is built for India, not adapted to it afterwards. These facts shape the product decisions in this PRD:

- **Scale of need.** The Census of India 2011 counted 50,72,914 people (about 50 lakh) with a hearing disability. Broader estimates of significant hearing loss in India run much higher, but the Census figure is the official one and is the one used in this PRD.
- **Interpreter shortage.** India has fewer than 300 certified ISL interpreters, according to ISLRTC (Indian Sign Language Research and Training Centre, New Delhi). A Deaf person at a hospital desk, bank, railway enquiry counter, college office or government seva kendra usually has no interpreter available.
- **The national authority is ISLRTC.** ISLRTC was set up on 28 September 2015 under the Department of Empowerment of Persons with Disabilities, Ministry of Social Justice and Empowerment, Government of India. Its ISL dictionary (3rd edition, February 2021) contains 10,000 terms. ISLRTC is the ground-truth reference for SignBridge's vocabulary and Learn module (Section 8.6).
- **Legal backdrop.** The Rights of Persons with Disabilities (RPwD) Act, 2016 is the governing accessibility law in India. SignBridge's accessibility requirements (WCAG 2.1 AA, visual-first design) are written to support, not replace, the rights that Act recognises. SignBridge is not a certified accessibility service and makes no such claim.
- **Privacy law.** Personal data handling follows the spirit of India's Digital Personal Data Protection (DPDP) Act, 2023: collect the minimum, store it locally, take explicit consent, and let the user export and delete everything. SignBridge's design — no raw video stored, landmark-only samples, opt-in only — already meets this; the consent screen must say so in plain language.
- **Regional variation is real.** ISL is used across India but sign forms vary by region and by Deaf school and community. A dataset recorded in one city is not "all of ISL" (see INCLUDE, recorded in Chennai, Section 8.2). SignBridge must therefore: (a) validate every sign against ISLRTC or a local ISL reviewer, (b) record its own signers from more than one region where possible, and (c) report per-signer and per-region results instead of hiding variation inside one accuracy number.
- **Indian languages in the UI and replies.** The hearing partner in India may type in English, Hindi, or a mix. Reverse mode must render Devanagari correctly in large text, quick replies should include common Indian counter phrases in English and Hindi (for example "Please wait / कृपया प्रतीक्षा करें", "The doctor will see you shortly"), and Hindi speech is supported only where an operating-system Hindi voice is actually installed — test on the target machine, do not assume it.
- **Indian hardware and connectivity reality.** Target machines are ordinary Indian college and home laptops — often older, CPU-only, with a 720p or lower webcam — and internet access may be slow, metered or absent. That is why SignBridge is offline-first, CPU-only, has no cloud account, no hosted TTS and no large runtime downloads, and must run in one command after a one-time setup.
- **Cost target: ₹0 to run.** No paid APIs, no cloud hosting, no subscriptions. Every library and dataset in this PRD is free for the stated (non-commercial, academic) use, subject to the licences in Sections 8 and 9.

### 2.1 Primary Indian use scenarios

| Scenario | What the signer needs to say | Signs it uses |
| --- | --- | --- |
| Hospital / clinic reception | "I NEED DOCTOR", "PAIN", "I AM SICK", "MEDICINE" | I, Need, Doctor, Pain, Sick, Medicine, Help |
| Pharmacy | "MEDICINE", "WHERE" | Medicine, Where |
| College / school office | "HELLO", "I NEED HELP", "THANK YOU" | Hello, I, Need, Help, Thank You |
| Bank / post office / seva kendra | "HELLO", "HELP PLEASE", "HOME" (address questions) | Hello, Help, Please, Home |
| Railway / bus enquiry | "WHERE WASHROOM", "WATER", "FOOD" | Where, Washroom, Water, Food |
| At home / with family | Everyday words with family and friends | Family, Friend, Yes, No, Sorry, Goodbye |

---

## 3. Problem, users and objectives

### 3.1 Problem

- A Deaf or hard-of-hearing ISL user who wants to communicate with someone who does not know ISL — at a hospital desk, a college office, a shop counter — often has no interpreter available, because India has fewer than 300 certified ISL interpreters for about 50 lakh people counted with a hearing disability in Census 2011.
- Existing student projects mostly recognise single static hand shapes (alphabets) from a single frame. Most real ISL words are dynamic, so those approaches fail on everyday vocabulary.
- Most demos also have no rejection of non-signs, no confirmation step and no privacy story, which makes them unsafe for real use.

**Opportunity:** a small, validated, honest vocabulary with windowed landmark classification, an Idle class, a confirm-before-speak flow and a reverse text channel, built to be evaluated on unseen signers.

### 3.2 User classes

| User class | Description and needs | Technical skill |
| --- | --- | --- |
| Signer (primary) | Deaf or hard-of-hearing ISL user. Needs reliable, visual-first feedback; must be able to correct errors; must never be misrepresented by a wrong spoken word. | Low to moderate |
| Hearing communication partner (primary) | Receptionist, teacher, clerk, doctor or stranger who does not know ISL. Needs to read the message quickly and reply by typing. | Low |
| Learner | Student or family member practising the supported signs. Needs demonstrations, practice feedback and progress. | Low |
| Developer / administrator | Team member who collects data, trains and evaluates models, reviews feedback samples and maintains the application. | High |
| ISL reviewer / evaluator | ISL teacher, Deaf signer or ISLRTC-linked expert who validates vocabulary and demonstrations; faculty and judges who evaluate the project. | Varies |

**Core user story:** As a signer at a hospital counter in India, I sign I, NEED, DOCTOR; I see each word appear as pending, confirm it, press Speak, and the receptionist hears it and types back what to do next.

### 3.3 Objectives and success measures

| ID | Objective | Success measure |
| --- | --- | --- |
| O1 | Recognise a defined ISL vocabulary in real time from a standard webcam | Signer-independent accuracy and macro-F1 targets AC-01 to AC-03; throughput and latency PER-01, PER-02 |
| O2 | Convert recognised signs into editable text and sentences | All FR-SEN requirements pass; UC-01 and UC-04 acceptance |
| O3 | Provide optional speech output | All FR-TTS requirements pass; works offline |
| O4 | Allow the hearing partner to reply with clearly displayed text | All FR-REV requirements pass; UC-03 acceptance |
| O5 | Support learning and practice of supported signs | All Must FR-LRN requirements pass; usability test |
| O6 | Let users correct errors and give feedback safely | All FR-FBK requirements pass; consent and privacy checks |
| O7 | Report measurable recognition quality | FR-TRN-07 evaluation report with confusion matrix delivered |
| O8 | Be accessible, private, safe and respectful of the Deaf community | NFR groups ACC, SEC, SAF, ETH verified |

### 3.4 Core use cases

| ID | Use case | Actor | Summary |
| --- | --- | --- | --- |
| UC-01 | Sign to Text | Signer | Perform a supported sign; system shows predicted word, confidence and top-3 alternatives; signer confirms; word is appended to the sentence bar. |
| UC-02 | Speak Sentence | Signer | Press Speak; system speaks the sentence and shows a visual speaking indicator with the spoken text. |
| UC-03 | Reply by Text | Hearing partner | Type a message or pick a quick reply; it is shown in large high-contrast text and added to the conversation log. |
| UC-04 | Correct Prediction | Signer | Mark a word "Wrong", pick from top-3 alternatives or the full vocabulary picker; correction is logged locally. |
| UC-05 | Practise a Sign | Learner | Watch the reference demonstration, perform the sign in the attempt window, get recognised / not recognised with confidence and a hint. |
| UC-06 | Contribute Sample (opt-in) | Signer | With explicit consent, store a landmark sequence only (no video) in a quarantine folder for developer review. |
| UC-07 | Train / Update Model | Developer | Run data checks and training with a config file; evaluate on unseen signers; save a versioned model bundle. |
| UC-08 | Configure Settings | Any user | Change camera, confidence threshold, Confirm / Auto mode, speech, font size and theme; settings persist locally. |


---

## 4. Scope

### 4.1 In scope — Release 1.0

- Real-time recognition of isolated ISL signs from a fixed vocabulary of 10–15 signs (Phase 1 prototype) growing to about 25 signs (final release).
- Gesture-to-text, sentence building with user confirmation / correction, and gesture-to-speech using offline text-to-speech.
- Reverse communication: typed text displayed clearly, including Devanagari (Hindi) input. This is text display, not text-to-sign translation.
- Learning and practice module with progress tracking.
- Feedback / correction logging; evaluation reports (accuracy, precision, recall, F1, confusion matrix, latency, FPS).
- Developer tooling for data collection, dataset management, training and evaluation.

### 4.2 Out of scope — Release 1.0

- Unrestricted continuous sign-language translation, or translation that models ISL grammar and non-manual markers (facial expression, head and body movement).
- Text-to-sign output (signing avatar or video synthesis) — reverse mode only displays text.
- Sign languages other than ISL; fingerspelling of full words (may be added later).
- Native mobile applications, cloud hosting, multi-user accounts and commercial deployment.
- Medical, legal or emergency-grade certification; any use as a replacement for qualified human interpreters.

### 4.3 Operating environment

| Item | Reference configuration |
| --- | --- |
| Computer | Laptop or PC, 64-bit, 4 cores (Intel Core i5 8th gen / AMD Ryzen 5 or better), 8 GB RAM, no GPU required |
| Camera | Built-in or USB webcam, 720p at 30 FPS recommended (640x480 minimum) |
| Operating system | Windows 10/11 (primary); Ubuntu 22.04+ and macOS 12+ (best effort) |
| Browser | Latest two stable versions of Chrome or Edge (primary), Firefox (secondary) |
| Runtime | Python 3.11 recommended (SRS range 3.10–3.12; confirm MediaPipe support at project start), pip, virtual environment |
| Network | Not required after installation (offline operation) |
| Display and audio | 1280x720 minimum display; speakers or headphones for speech output (optional) |

### 4.4 Constraints

- Python; OpenCV for image handling; MediaPipe Tasks API for landmarks. The legacy `mp.solutions` API ended support in March 2023 and shall not be used for new code.
- scikit-learn for the baseline classifier; Flask for the backend; HTML, CSS and JavaScript for the front end.
- Raw video shall not leave the device or be stored (SEC-01, SEC-02).
- Recognition is limited to the trained vocabulary; the system must not imply broader capability (ETH-05).
- The design shall run in real time on the reference hardware without a GPU (PER-07).
- Public datasets and ISLRTC material may be used only within their licence and acknowledgement terms (ETH-03).
- Training and live inference shall use the same feature-extraction code and configuration (FR-FEAT-06).
- Team and time: a student team of about four members and an estimated 22–35 working days.
- Running cost: ₹0 — no paid APIs, cloud services or subscriptions.

### 4.5 Feature summary (product-level view)

Priorities follow the SRS (M = Must, S = Should, C = Could). The SRS holds the full numbered list: **96 Must, 64 Should, 8 Could**.

| # | Feature | Key requirements | Pri | Phase |
| --- | --- | --- | --- | --- |
| F1 | Live recognition | Webcam preview, hand landmarks (2 hands), 30-frame normalised windows, classifier with confidence and top-3, Idle class, stability filter (K=5) and cooldown, "Not sure" state, at least 15 FPS | M | 1–2 |
| F2 | Input guidance | Hand out of frame, too dark, too far; landmark overlay toggle | S | 1–2 |
| F3 | Sentence builder | Pending word with Confirm (default) or Auto mode, delete, clear, undo, replace from top-3 or vocabulary picker, quick phrases, 50-sentence history | M/S | 2–3 |
| F4 | Text-to-speech | Speak confirmed sentence, stop, rate/volume/voice, visual speaking indicator, offline, English plus Hindi where a voice exists, text-only fallback | M | 3 |
| F5 | Reverse communication | Type box, 32 px+ high-contrast display, full-screen mode, two-sided log, quick replies, visual new-message alert, Devanagari input | M/S | 3 |
| F6 | Feedback and correction | Flag wrong word, local correction log, opt-in landmark-only contribution into a quarantine folder, export and delete | M | 3–4 |
| F7 | Learn and practise | Catalogue, demonstrations, practice with result in 3 s, quiz, progress, works without camera | M/S | 4 |
| F8 | Settings, onboarding, help | Consent screen (camera off until accepted), thresholds, themes incl. high contrast, About page with limitations and disclaimer | M/S | 1–4 |
| F9 | Developer tooling | Data collection, manifest, signer-independent splits, grouped CV, training, evaluation report, versioned model bundle | M | 1–5 |
| F10 | System services | Graceful errors, rotating logs without PII, health endpoint, start-up self-check | M/S | 1–5 |

### 4.6 Safety and trust rules (non-negotiable)

1. Confirm mode is the default. Only user-confirmed text is ever spoken (SAF-02, FR-TTS-09).
2. Below the confidence threshold the UI shows "Not sure", never a guess (SAF-03).
3. No more than 1 false word per minute on idle or out-of-vocabulary movement over 5 minutes (SAF-04).
4. Raw video is never stored; only landmarks, and only with explicit opt-in consent (SEC-02, FR-FBK-03).
5. The disclaimer "assistive aid, not a replacement for qualified human ISL interpreters" appears in the footer and About page.
6. The UI and docs never claim full sign-language translation (ETH-05).
7. Every sign and demonstration is validated by an ISL source before it ships (ETH-01).

---

## 5. Vocabulary — 25 signs

The list below is a candidate set chosen so realistic hospital and public-counter sentences can be built, for example "I NEED DOCTOR", "WHERE WASHROOM", "I NEED MEDICINE", "PAIN HELP".

The final list shall be validated against ISLRTC resources or by an ISL-knowledgeable reviewer before any model is trained (ETH-01). Static / dynamic type and one- or two-handed status are to be decided and recorded in the vocabulary file after validation.

| Category | Signs | Count |
| --- | --- | ---: |
| Greetings and courtesy | Hello, Goodbye, Thank You, Please, Sorry | 5 |
| Responses and urgency | Yes, No, Help, Emergency | 4 |
| Pronouns, verbs, questions | I, You, Need, Where, What | 5 |
| Everyday needs | Water, Food, Medicine, Washroom, Home | 5 |
| Health and places | Doctor, Hospital, Pain, Sick | 4 |
| People | Friend, Family | 2 |
| **Total** |  | **25** |

**Phase 1 subset (12 signs, suggested):** Hello, Thank You, Yes, No, Help, Water, Food, Medicine, Doctor, Pain, I, Need — chosen to be visually distinct and to cover the hospital scenario end to end.

**Idle / No-sign class:** Every vocabulary entry also receives an Idle / No-sign companion class during training, covering rest poses, transitions and unrelated movement, with at least as many samples as the average vocabulary class (DAT-05).


---

## 6. Product modules and must-have requirements

Requirement IDs follow the SRS. Priority: M = Must, S = Should, C = Could. This section lists the Must requirements in full and summarises the rest; the SRS remains the authority for every ID.

| Module | Summary | Requirement group | Phase |
| --- | --- | --- | ---: |
| M1 Live recognition | Webcam preview, hand / pose landmark detection, feature extraction, classification with confidence, idle rejection and stability filtering | FR-CAM, DET, FEAT, REC | 1–2 |
| M2 Sentence builder | Assemble recognised words, confirm / auto mode, delete, clear, undo, replace from alternatives, quick phrases, history | FR-SEN | 2–3 |
| M3 Text-to-speech | Speak sentence offline, rate / volume / voice, stop, visual speaking indicator | FR-TTS | 3 |
| M4 Reverse communication | Partner types a message; large high-contrast display; conversation log; quick replies | FR-REV | 3 |
| M5 Learn and practise | Sign catalogue, demonstrations, practice with recognition feedback, quizzes, progress | FR-LRN | 4 |
| M6 Feedback and correction | Flag wrong predictions, correction log, consented landmark-sample contribution, export / delete | FR-FBK | 3–4 |
| M7 Settings, onboarding and help | Consent, tutorial, thresholds, accessibility options, About page with limitations | FR-SET | 1–4 |
| M8 Developer tooling | Data collection, dataset manifest, signer-independent splits, training, evaluation, model bundle | FR-TRN | 1–5 |
| M9 System services | Error handling, logging, health check, startup self-check | FR-SYS | 1–5 |

### 6.1 M1 — Camera, detection, features and recognition

**Camera and capture (FR-CAM, Must):**

- FR-CAM-01: Request webcam permission and display a live preview on the Translate screen.
- FR-CAM-02: Show a clear message with remedial steps when the camera is missing, busy or permission is denied.
- FR-CAM-04: Capture at least 640x480 and process at least 15 FPS on the reference hardware.
- FR-CAM-05: User can start, pause and stop recognition at any time; the camera is released when recognition is stopped.
- FR-CAM-06: A persistent indicator is visible whenever the camera is active.

**Hand and pose detection (FR-DET, Must):**

- FR-DET-01: Detect up to two hands per frame and return 21 three-dimensional landmarks per hand using the MediaPipe Hand Landmarker (Tasks API).
- FR-DET-04: Handle frames with no detected hand without error and mark them as "no hand".

Should-level additions include handedness, a toggleable skeleton overlay, real-time input-quality guidance (hand out of frame, too dark, too far), pose landmarks in Phase 2, and configurable detection thresholds (default 0.5).

**Feature extraction (FR-FEAT, Must):**

- FR-FEAT-01: Normalise landmarks for translation (relative to the wrist or a body reference) and for scale (hand or shoulder size).
- FR-FEAT-02: Compute per-frame features: normalised coordinates, selected inter-landmark distances and finger-joint angles.
- FR-FEAT-03: Build temporal feature windows of N consecutive frames (default 30, configurable) including frame-to-frame velocity features.
- FR-FEAT-06: Training and live inference use the identical feature-extraction code and configuration; the feature configuration is stored inside the model bundle.

**Sign recognition (FR-REC, Must):**

- FR-REC-01: Classify each feature window into one supported vocabulary label or an Idle / No-sign class.
- FR-REC-02: Output a confidence score (0 to 1) and the top-3 alternative labels.
- FR-REC-03: Accept a prediction only if confidence is at least the threshold (default 0.80, configurable) and the same label is stable for K consecutive windows (default 5, configurable); otherwise show "Not sure".
- FR-REC-04: After a word is accepted, a cooldown (default 1.0 s) prevents the same sign being accepted repeatedly, unless the hands left the frame or returned to Idle.
- FR-REC-05: Handle both static and dynamic signs in one unified approach.
- FR-REC-06: Include an explicit Idle / No-sign class trained on rest poses, transitions and non-sign movement.
- FR-REC-07: Show the current label and confidence in real time, with the accepted word appearing within 500 ms of sign completion.
- FR-REC-08: Load the model, label map and feature configuration from versioned files; extending the vocabulary needs only retraining and replacing these files, not source-code changes.

### 6.2 M2 — Sentence builder (FR-SEN, Must)

- FR-SEN-01: Each accepted word is appended to the current sentence shown in a sentence bar.
- FR-SEN-02: In Confirm mode (default) an accepted word is shown as pending and added only after user confirmation; in Auto mode it is added immediately.
- FR-SEN-03: User can delete the last word, clear the sentence and undo the last action.
- FR-SEN-04: User can replace a wrongly recognised word with one of the top-3 alternatives or any vocabulary word.

Should-level: on-screen vocabulary picker, select any word to delete or replace, one-tap quick phrases (for example "I need help", "Where is the doctor?"), and a session history of at least the last 50 sentences.

### 6.3 M3 — Text-to-speech (FR-TTS, Must)

- FR-TTS-01: Speak the current sentence when the user presses Speak.
- FR-TTS-03: User can stop or mute speech at any time.
- FR-TTS-05: Speech works offline using local operating-system voices (for example pyttsx3, or browser Web Speech API with local voices).
- FR-TTS-06: While speaking, show a visual indicator and the spoken text so the signer can verify what is being said.
- FR-TTS-07: English speech is supported; Hindi speech is supported where a voice is installed.
- FR-TTS-08: If no voice is available, inform the user and continue in text-only mode.
- FR-TTS-09: In Confirm mode, never speak an unconfirmed or low-confidence word.

Use pyttsx3 for offline speech. Do not use gTTS — it needs the internet and breaks the offline requirement.

### 6.4 M4 — Reverse communication (FR-REV, Must)

- FR-REV-01: Provide a text box where the hearing partner can type a message and submit it with Enter or a button.
- FR-REV-02: Display a submitted message in large, high-contrast text (default at least 32 px, adjustable) readable at about one metre.
- FR-REV-07: User can clear messages and conversation history.

Should-level: full-screen "show message" mode, two-sided conversation log with distinct labels, colours and timestamps, editable quick replies (for example "Please wait / कृपया प्रतीक्षा करें", "The doctor will see you shortly"), a visual new-message notification, and Unicode input including Devanagari.

This module displays typed text for the signer to read. It is not text-to-sign translation.

### 6.5 M5 — Learn and practise (FR-LRN, Must)

- FR-LRN-01: List all supported signs grouped by category, with search and filter.
- FR-LRN-02: Each sign page shows a reference demonstration (video, animation or image sequence), a text description, the category and an example use.
- FR-LRN-03: Reference media is recorded by the team with consent of an ISL expert or Deaf signer, or used under licence or permission with the required attribution.
- FR-LRN-04: In practice mode the learner selects a sign, performs it, and the system reports recognised / not recognised with confidence within 3 seconds of completion.
- FR-LRN-12: The Learn module states that it is a supplementary aid and not a substitute for formal ISL instruction.

Should-level: countdown and attempt window (default 5 s) with live landmark overlay, quiz mode (default 10 random signs), per-sign attempts / successes / last-practised time stored locally, hints after a failed attempt, browsing without a camera, and progress reset.

### 6.6 M6 — Feedback and correction (FR-FBK, Must)

- FR-FBK-01: User can flag any recognised word as incorrect and choose the correct label.
- FR-FBK-02: Each correction is logged locally with timestamp, predicted label, corrected label, confidence, model version and session ID.
- FR-FBK-03: Contribution of landmark samples is opt-in, off by default, and enabled only after an explicit consent step; only landmark sequences (never video or images) are stored.
- FR-FBK-05: Contributed or corrected samples are quarantined and reviewed by an administrator before use in training; the system does not learn online automatically.

### 6.7 M7 — Settings, onboarding and help (FR-SET, Must)

- FR-SET-01: On first run, show a consent and onboarding screen explaining camera use, local processing, data stored and limitations; the camera stays off until the user accepts.
- FR-SET-04: The About page shows application version, model version, vocabulary size, the latest measured accuracy, known limitations, third-party licences and dataset acknowledgements.
- FR-SET-06: The footer and About page carry the notice: "SignBridge is an assistive aid and not a replacement for qualified human ISL interpreters."

### 6.8 M8 — Developer tooling (FR-TRN, Must)

- FR-TRN-01: A data-collection tool records labelled landmark sequences from the webcam with countdown, label prompt, signer ID, session ID and camera / lighting metadata.
- FR-TRN-03: A dataset manifest (CSV or JSON) holds per-sample metadata: sample ID, label, signer ID, session ID, source (own / public), licence, date and quality flag.
- FR-TRN-04: Data splits are signer-independent (train, validation and test disjoint by signer); random frame-level splitting is prohibited.
- FR-TRN-05: Training is reproducible: fixed random seeds, a config file and logged library versions.
- FR-TRN-07: The evaluation script outputs accuracy, per-class precision, recall and F1, a confusion matrix (image and CSV), inference latency and FPS, stored with the model version.
- FR-TRN-08: Each model is saved as a versioned bundle: model file, label map, feature config, metrics and a hash of the training manifest.

### 6.9 M9 — System services (FR-SYS, Must)

- FR-SYS-01: All runtime exceptions are handled gracefully with user-friendly messages; stack traces are not shown to end users.

Should-level: rotating local logs with no video and no personally identifiable information, a health endpoint reporting whether the model, vocabulary and database are loaded, and a startup self-check with an actionable error if a file is missing.

### 6.10 User interface screens

| Screen | Main elements |
| --- | --- |
| Translate | Mirrored webcam preview with optional landmark overlay; status chip; current prediction with confidence bar and numeric value; top-3 alternatives; pending word with Confirm / Reject; sentence bar; Speak, Delete, Clear, Undo; quick phrases; vocabulary picker |
| Conversation | Two-sided log (signer / partner); partner text box; quick replies; full-screen large-text view |
| Learn | Sign catalogue with categories and search; sign page with demonstration and description; Practice; Quiz; progress overview |
| Settings | Camera, thresholds, Confirm / Auto mode, speech, font size, theme, language, data export / delete, contribution consent |
| Help / About | Tutorial, limitations, model and vocabulary info, accuracy summary, licences and acknowledgements, disclaimer |

UI Must requirements: a single-page browser application with persistent navigation to Translate, Conversation, Learn, Settings and Help (UI-01); Translate presents preview, prediction and sentence bar together without scrolling at 1280x720 (UI-02); every status or error is shown visually as text plus icon, never by colour alone (UI-03); primary actions are large buttons with labels and keyboard shortcuts (UI-04).

Accessibility: WCAG 2.1 AA contrast, keyboard shortcuts, 200% text zoom, no colour-only cues, no audio-only information.


---

## 7. Architecture, stack, API and data

### 7.1 Layered architecture

All layers run on the user's machine. The data layer is local only.

**Presentation layer — Browser (HTML / CSS / JavaScript)**

- Translate screen, Conversation screen, Learn and Practice, Settings and Help, Web Speech API (optional TTS)

**Application layer — Flask (Python)**

- REST / WebSocket API, session and sentence logic, TTS service (pyttsx3), learning and progress service, feedback and logging

**Recognition engine — Python**

- Frame decoder (OpenCV), MediaPipe Hand / Pose Landmarker, feature extractor (shared with training), classifier and rejection filter

**Data layer — Local storage only**

- SQLite (progress, feedback), model bundle, vocabulary and label map, reference media, landmark dataset and manifest, config and logs

### 7.2 Pinned stack — read the version traps first

| Component | Use | Licence (verify at release) |
| --- | --- | --- |
| Python 3.11 (recommended) | Runtime | PSF |
| OpenCV | Image decoding, resizing, drawing, developer video I/O | Apache 2.0 (4.5+) |
| MediaPipe (Tasks API) | Hand and pose landmark detection | Apache 2.0 |
| scikit-learn, NumPy, pandas | Baseline classifiers, data handling, metrics | BSD |
| TensorFlow / Keras or PyTorch (optional) | LSTM / GRU / 1D-CNN sequence models | Apache 2.0 / BSD |
| Flask | Local web server and REST API | BSD |
| pyttsx3 / Web Speech API | Offline text-to-speech | MPL 2.0 / browser |
| SQLite | Local database | Public domain |
| Matplotlib | Confusion matrix and report figures | PSF-based |

**MediaPipe and Python traps (verified in research, 1 December 2026):**

- Use Python 3.11. The official setup page claims Python 3.9–3.14, but wheels have historically covered 3.9–3.12 most reliably. Avoid 3.13+ until you have tested a clean install.
- Never run `pip install mediapipe` unpinned. Version 0.10.21 was the last full wheel shipping the classic Solutions API; from 0.10.30 the PyPI wheel is a Tasks-only stub with no `solutions`. Pin MediaPipe, `protobuf`, `numpy`, `opencv-python` and `scikit-learn` together in `requirements.txt` and test the full collect → train → serve loop in a clean virtual environment before freezing.
- A working pin pattern used by a Tasks-API project is `mediapipe>=0.10.14,<0.10.30` with `protobuf 4.25.9`. Test your chosen pin; do not copy a legacy pin such as `mediapipe==0.10.9` from old repos.
- The legacy `mp.solutions` API (Hands / Pose / Holistic / FaceMesh) ended support on 1 March 2023. Any tutorial or repo using `mp.solutions.hands` will fail on current MediaPipe. Grep borrowed code for `solutions`, `mp_hands.Hands`, `mp_holistic.Holistic` and `drawing_utils` before using it.
- Model file: `hand_landmarker.task` (about 7.8 MB), downloaded once from the official MediaPipe models storage and bundled for offline use. Pin the versioned `/1/` path, verify the hash after download, and bundle the file explicitly if you package the app — `.task` files are not included automatically.
- Official docs: [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) and [MediaPipe Python setup](https://developers.google.com/edge/mediapipe/solutions/setup_python)

### 7.3 Running modes — the corrected rule

MediaPipe Tasks has three different running modes. They are **not** interchangeable, and this merged PRD fixes the earlier draft's line that suggested using VIDEO mode for live frames:

| Running mode | Use it for | Python call |
| --- | --- | --- |
| `IMAGE` | Single still images | `detect()` |
| `VIDEO` | Video **files** — batch extraction from INCLUDE / CISLR / FDMSE-ISL clips, and recorded samples | `detect_for_video(mp_image, timestamp_ms)` with monotonic millisecond timestamps |
| `LIVE_STREAM` | **Live webcam frames** in the running app | `detect_async(mp_image, timestamp_ms)` with a result callback |

Rules:

- Batch dataset extraction uses `VIDEO`. Live recognition uses `LIVE_STREAM`. Do not run live webcam frames through `VIDEO` mode — timestamps and asynchronous result handling will be wrong.
- The landmark and feature code *around* the landmarker (normalisation, windowing, hand ordering) is one shared module for both paths (FR-FEAT-06). Only the running mode differs.
- Handedness is the subject's hand, so a mirrored webcam image inverts the labels — handle this consistently in training and live code.

**Correct Tasks API pattern — VIDEO mode (batch extraction from files):**

```python
import mediapipe as mp

BaseOptions = mp.tasks.BaseOptions
HandLandmarker = mp.tasks.vision.HandLandmarker
HandLandmarkerOptions = mp.tasks.vision.HandLandmarkerOptions
VisionRunningMode = mp.tasks.vision.RunningMode

options = HandLandmarkerOptions(
    base_options=BaseOptions(model_asset_path="hand_landmarker.task"),
    running_mode=VisionRunningMode.VIDEO,
    num_hands=2,
    min_hand_detection_confidence=0.5,
    min_hand_presence_confidence=0.5,
    min_tracking_confidence=0.5,
)
with HandLandmarker.create_from_options(options) as landmarker:
    result = landmarker.detect_for_video(mp_image, timestamp_ms)
```

**Correct Tasks API pattern — LIVE_STREAM mode (live webcam):**

```python
import mediapipe as mp

def on_result(result, output_image, timestamp_ms):
    # push landmarks into the shared 30-frame window buffer here
    pass

options = mp.tasks.vision.HandLandmarkerOptions(
    base_options=mp.tasks.BaseOptions(model_asset_path="hand_landmarker.task"),
    running_mode=mp.tasks.vision.RunningMode.LIVE_STREAM,
    num_hands=2,
    result_callback=on_result,
)
with mp.tasks.vision.HandLandmarker.create_from_options(options) as landmarker:
    landmarker.detect_async(mp_image, timestamp_ms)
```

**Holistic Landmarker note:** MediaPipe Tasks does document a Holistic Landmarker (face + hand + pose, 543+ landmarks) including for Python. That claim in the second draft was checked and is correct. SignBridge still does **not** adopt it in Release 1.0 — the SRS specifies Hand Landmarker plus Pose Landmarker in Phase 2, and the Holistic feature vector is too heavy for the CPU-only, under-500 ms target. Revisit only with a measured reason.

**Feature shape:** 2 hands × 21 landmarks × 3 coordinates = 126 values per frame. A 30-frame window flattened for Random Forest / SVM is 30 × 126 = 3,780 features. Zero-pad a missing second hand, sort hands by handedness, and wrist-normalise every frame the same way in collection and in serving.

### 7.4 Internal API (indicative, localhost only)

The API is bound to localhost only (127.0.0.1). Paths and payloads below are indicative and shall be finalised in design.

| Method and path | Purpose |
| --- | --- |
| `GET /` | Serve the web application |
| `WS /ws/stream` or `POST /api/frame` | Receive frames (or landmark windows) from the browser; return prediction, confidence, top-3, accepted flag |
| `GET /api/vocabulary` | Vocabulary list with categories and media paths |
| `POST /api/speak`, `POST /api/stop` | Start or stop server-side TTS (if used) |
| `POST /api/feedback` | Store a correction |
| `POST /api/sample` | Store an opt-in landmark sample (quarantine) |
| `GET/POST /api/progress` | Read or update learner progress |
| `GET/POST /api/settings` | Read or update settings |
| `GET /api/health` | Model, vocabulary and database status and versions |
| `POST /api/data/export`, `DELETE /api/data` | Export or delete local user data |

### 7.5 Logical data model — SQLite

| Table | Key fields | Purpose |
| --- | --- | --- |
| signs | sign_id, label, category, description, media_path, sign_type (static/dynamic), hands (1/2), isl_validated, validated_by, source | Vocabulary and reference content |
| progress | sign_id, attempts, successes, last_attempt_ts | Learner progress (local) |
| feedback | feedback_id, ts, session_id, predicted_label, corrected_label, confidence, model_version | Correction log |
| samples | sample_id, label, signer_code, file_path, consent_ts, status (quarantined/approved/rejected) | Opt-in contributed landmark samples |
| sentences | sentence_id, ts, session_id, raw_gloss, display_text, spoken (bool) | Session history |
| messages | message_id, ts, session_id, sender (signer/partner), text | Conversation log |
| settings | key, value | User preferences |
| model_registry | model_version, created_ts, vocab_size, metrics_json, active (bool) | Model bundle metadata |

### 7.6 Data retention and deletion

- Raw video and images: never stored (processed in memory only).
- Logs, history, progress and settings: stored locally; the user can export and delete them at any time.
- Contributed samples: landmark-only, stored only with consent, deleted on request, excluded from training until reviewed.
- Each sample stores: landmark sequence, label, signer code, session ID, source, licence, capture conditions and handedness (DAT-04). Participant data is pseudonymised; no names, faces or raw video are stored (DAT-07).


---

## 8. Datasets — INCLUDE, CISLR, FDMSE-ISL, ISLTranslate, iSign and ISLRTC

No public dataset covers all 25 SignBridge signs. Plan to self-collect a large part of the vocabulary, and to build the Idle / No-sign class yourself.

**Licence rule for this whole section:** almost every ISL dataset below is **non-commercial**. That is fine for a student / academic project. It is not fine for a commercial product. Keep the licence register (Step 0) current, and never describe a CC-BY-NC dataset as permissively licensed.

### 8.1 Dataset requirements (DAT, Must unless noted)

- DAT-01: Training data contains only ISL signs validated for the chosen vocabulary; sources and labels are recorded in the manifest.
- DAT-02: Record your own webcam data from at least 5 signers (10 or more preferred) with at least 20 samples per sign per signer, varied across lighting, background and camera position.
- DAT-05: The Idle / No-sign class contains at least as many samples as the average vocabulary class, covering rest, transition and unrelated movement.
- DAT-06: Dataset licences and acknowledgements are tracked in a licence register.
- DAT-03 (Should): Public datasets may be used for pre-training or additional samples; because they are laboratory or studio recordings, final evaluation uses webcam data to measure the domain gap.

### 8.2 INCLUDE — the only immediately downloadable ISL word dataset

- Paper: Sridhar et al., "INCLUDE: A Large Scale Dataset for Indian Sign Language Recognition", ACM Multimedia 2020. DOI: https://doi.org/10.1145/3394171.3413528
- Size: 263 signs in 15 categories, about 4,287 videos (some sources round this to 4,292), 7 signers, average about 16–17 samples per class. Subset INCLUDE-50: 50 signs, about 943 videos.
- **Recording location — verified:** the videos were recorded with Deaf students of St. Louis School for the Deaf, Adyar, **Chennai, Tamil Nadu**. This was stated as unverified in one review pass; it has since been confirmed from the dataset's own descriptions. The product implication stands: INCLUDE represents one region's signing, and ISL varies regionally, so check every INCLUDE sign against ISLRTC / a local reviewer before teaching or training on its form.
- Access: Metadata on Hugging Face at https://huggingface.co/datasets/ai4bharat/INCLUDE — the videos themselves are downloaded from Zenodo record 4010759 at https://zenodo.org/records/4010759 (about 57 GB in total) using the script linked from the Hugging Face page. Code: https://github.com/AI4Bharat/INCLUDE (MIT, 43 stars)
- Licence — **unresolved:** CC BY 4.0 is claimed by some mirrors, CC BY-NC-SA 4.0 is claimed for the source by a derived dataset. The Zenodo record returned HTTP 403 on direct fetch during research on 1 December 2026, so the licence could not be read from the primary source. Re-check the Zenodo licence field before redistributing data or a model trained on it, and cite Sridhar et al. 2020 in any case. Treat commercial use as not cleared until this is resolved.
- How to use it: filter the Hugging Face metadata to the labels you need, run MediaPipe Hand Landmarker (Tasks API, **VIDEO mode**) over each video, resample to 30 frames, wrist-normalise, zero-pad a missing second hand, and save one `(30, 126)` `.npy` file per clip. Do not train on raw video. If signer IDs cannot be recovered, treat INCLUDE as a validation set only and do the signer-independent test on self-collected data.

**Bonus derived landmark set (verify before use):** "Silent Voice" on IEEE DataPort — MediaPipe Holistic landmark tensors derived from INCLUDE, 4,276 sequences, 261 signs, each `(60, 225)`, wrist-normalised: http://ieee-dataport.org/documents/silent-voice-mediapipe-holistic-landmark-tensors-261-indian-sign-language-words-derived — Take the 42 hand landmarks per frame and resample 60 → 30 frames for the fastest path to a real ISL landmark training set. Licence stated on that page: CC BY-NC-SA 4.0. Verify download and licence on IEEE DataPort before use; this source was found via search, not live-fetched, during research.

### 8.3 CISLR — large word vocabulary, few videos per word, non-commercial

- Paper: Joshi et al., "CISLR: Corpus for Indian Sign Language Recognition", EMNLP 2022. From IIT Kanpur's Exploration Lab.
- Size: **7,050 videos covering about 4,765 words, 71 signers** — roughly 1–2 videos per word (a one-shot / few-shot regime, not a per-word training set).
- Access: Hugging Face `Exploration-Lab/CISLR`, gated — you must agree to share contact details before download.
- Licence — **corrected: CC-BY-NC.** The second draft's claim that "the page lists afl-3.0" is wrong and is removed. The ISLTranslate README itself states "The CISLR dataset follows CC-BY-NC license", and the CISLR paper and secondary sources agree: share and adapt with credit, **no commercial use**.
- How to use it in SignBridge: vocabulary coverage check and few-shot reference only. With 1–2 videos per word it cannot train SignBridge's 25 classes by itself. Do not plan Phase 1 around it.

### 8.4 FDMSE-ISL — large, but request-only

- Paper: Patra et al., arXiv:2407.14224 (2024): https://arxiv.org/abs/2407.14224 — Journal version: https://link.springer.com/article/10.1007/s10044-025-01529-3
- Size: 2,002 sign words, 40,033 videos, 20 deaf signers (10 male, 10 female), about 36 hours, recorded in a lab. Subset FDMSE-ISL400: 400 classes, 8,000 videos.
- Access: available upon request via the site cited in the paper's data-availability statement. No open licence and no direct download were found. Request it early in Phase 0, assume weeks of delay or no reply, and do not plan the schedule around it.
- Value if granted: 20 signers is the only ISL source large enough for a genuine leave-signers-out split (for example train 14 / validation 3 / test 3).
- Code (reference only): https://github.com/suvajit-patra/sl-hwgat (MIT, 10 stars) — a GPU graph-transformer. Read its metadata and keypoint code for how to structure a signer split; do not adopt the model, which is incompatible with CPU-only, under-500 ms, Flask goals.

### 8.5 ISLTranslate and iSign — sentence-level, future scope only

These are continuous / sentence-level datasets. SignBridge Release 1.0 recognises isolated words, so neither is used for training in this PRD. They are recorded here, correctly, for future scope.

**ISLTranslate**

- Paper: Joshi, Agrawal and Modi, "ISLTranslate: Dataset for Translating Indian Sign Language", Findings of ACL 2023. From IIT Kanpur / IIT Hyderabad's Exploration Lab.
- Size — **corrected and fixed to one number: 31,222 ISL–English sentence/phrase pairs**, vocabulary 11,655. The paper states 31,222 exactly (rounded to "31k" in its abstract). The repo README's introduction says "30k" — that is the same dataset rounded differently, which is why the second draft contradicted itself ("about 30k" in one section, "about 31k" in another). This PRD uses **31,222** everywhere.
- Source of the videos: publicly available educational videos, mostly from ISLRTC (91.4%) and the Deaf Enabled Foundation (8.6%).
- Licence: **CC-BY-NC 4.0** (non-commercial).
- Repo: https://github.com/Exploration-Lab/ISLTranslate

**iSign**

- Paper: Joshi et al., "iSign: A Benchmark for Indian Sign Language Processing", Findings of ACL 2024. IIT Kanpur, with ISLRTC and Microsoft IDC India contributors.
- Size: **118,228 ISL–English video–sentence/phrase pairs** — the largest ISL dataset in this list. It incorporates ISLTranslate and CISLR after permission from their authors, plus ISLRTC, ISH News and Deaf Enabled Foundation material.
- Licence: non-commercial (reported as CC-BY-NC-SA 4.0); access is gated — confirm the exact licence on the dataset page before any use.
- Site: https://exploration-lab.github.io/iSign/
- Use in SignBridge: future scope only (sentence-level translation benchmark). Not a Release 1.0 training source.

### 8.6 ISLRTC ISL Dictionary — ground truth for the Learn module

- Source: https://islrtc.nic.in/faq/ — 10,000 terms in 6 categories (3rd edition, February 2021), video only, signed by Deaf signers only, with English / Hindi captions. Also published through ISLRTC's YouTube channel, the DIKSHA platform and the Sign Learn app.
- Terms — **corrected wording:** the dictionary is available to watch and learn from, and ISLRTC's terms allow use for research, teaching and development of ISL-related technology provided (1) the data are not resold or used for profiteering, and (2) acknowledgement is given to ISLRTC, the Department of Empowerment of Persons with Disabilities, Ministry of Social Justice and Empowerment, Government of India. "Free on YouTube / DIKSHA" does **not** mean free to download, bulk-copy or redistribute inside your app.
- Use it as the ground-truth reference for which sign form to teach and collect for each word, and cite ISLRTC in the app and docs. Do not scrape, bulk-download or redistribute its videos. No downloadable dataset or API was found.

### 8.7 Vocabulary coverage gap

Only a few SignBridge signs were directly confirmed in public dataset previews during research (Thank You, Friend, House / Home, Hello). Expect to self-collect at least: Emergency, Medicine, Doctor, Hospital, Pain, Sick, Washroom, Goodbye, Need and Family — plus the full Idle class. Do the full 25-sign mapping against the INCLUDE label list and, if access is granted, the FDMSE-ISL label list, in Phase 0 before finalising Phase 1 scope.


---

## 9. GitHub repos you can use

Ranking is by fit to the SignBridge SRS (ISL + Flask + webcam + 30-frame landmarks + scikit-learn baseline, then optional LSTM + sentence builder + offline TTS + CPU-only), then licence permissiveness, then maintenance and stars. Stars and licences were verified live on GitHub on 1 December 2026 in the research report. Accuracy, FPS and latency claims in these repos are self-reported and were not independently benchmarked.

**The rule for all of them: copy the architecture and patterns, not the code verbatim — especially for repos with no licence, which are all-rights-reserved by default.**

### 9.1 Ranked repos from the first research pass

**1. Life-Experimentalist / SignLanguageDetector — best sklearn + Flask skeleton (safe to reuse)**

- URL: https://github.com/Life-Experimentalist/SignLanguageDetector
- 0 stars, 21 commits, created 2025-02-26, licence Apache-2.0
- What it does: Flask, webcam → MediaPipe → Random Forest → browser inference; training CLI (`collect_imgs.py` → `create_dataset.py` → `train_classifier.py`); `POST /api/predict`; hot model swap.
- Reuse: training CLI stages, normalised-landmark dataset, Random Forest training with per-class F1 report, Flask `/api/predict`, model hot-swap.
- Avoid: it is single-frame / static only — add the 30-frame window yourself. It is ASL / general, not ISL. Disable its anonymous telemetry ping.

**2. GestureTalk — closest ISL end-to-end system (study only, no licence)**

- URL: https://github.com/sharonmary15/GestureTalk
- 1 star, 1 commit, created 2026-06-30, no licence listed
- What it does: Real-time ISL Flask app, LSTM (28 classes: 27 signs + `NO_SIGN`), 20-frame window, 126 features per frame, wrist normalisation, prediction averaging, sentence builder, model file included, dataset not included, about 95.48% validation claimed on self-collected data.
- Reuse (architecture only): Flask structure, `collect_sequences.py` / `train_lstm_model.py` pattern, normalisation, stabilisation and sentence builder. Vocabulary overlap is 13 of 25 SignBridge signs: Hello, Thank You, Please, Sorry, Yes, No, Help, Where, What, Water, Food, I, You.
- Avoid: no licence means do not copy code verbatim without permission. It uses gTTS and Google Translate, which are online — replace with pyttsx3. Change its 20-frame window to 30.

**3. raghul178 / SIGN-LANGUAGE-DETECTION — exact 30-frame ISL LSTM (pattern only, no licence)**

- URL: https://github.com/raghul178/SIGN-LANGUAGE-DETECTION
- 4 stars, 5 commits, created 2026-01-14, no licence file (README says educational and research purposes only)
- What it does: ISL, 30-frame sequences, 42 features (x, y, wrist-normalised, single hand), PyTorch LSTM, 9 signs (I, Want, Water, Hi, You, OK, Love, Thank You, Help), sentence builder, pre-recorded audio.
- Reuse (pattern): 30-frame `.npy` collection in `data/<WORD>/`, wrist normalisation, LSTM input shape, sentence builder with confidence filter.
- Avoid: data and audio folders are not included, so it will not run as cloned. Single-hand only — SignBridge needs two hands. It uses the legacy MediaPipe Hands API in practice — rewrite on the Tasks API.

**4. Omega-127 / Indian-Sign-Language-Recognition — most honest ISL research pipeline**

- URL: https://github.com/Omega-127/Indian-Sign-Language-Recognition
- 1 star, 81 commits, created 2026-06-21, licence MIT
- What it does: ISL, Tasks API with `.task` files committed, INCLUDE-50 (943 videos), Bi-LSTM, signer-independent test 36.6% versus validation about 55%.
- Reuse: Tasks API model download and setup, `extract_keypoints.py`, INCLUDE-50 metadata, and its honest evaluation and debugging notes on hand dropout, pose scale mismatch and dead-frame trimming.
- Avoid: its 1,692-dimension Holistic vector is too heavy for the under-500 ms CPU target — use hand-only 126 per frame. It uses record-then-classify, not a sliding window, and online translation / TTS. It uses Streamlit, not Flask.
- Why it matters: it is the clearest warning in the research. Expect a large validation-to-test gap on unseen signers, and design Phase 1 around it.

**5. Bhanuveer / GLOSSA — Flask + Random Forest pattern (ASL)**

- URL: https://github.com/Bhanuveer/GLOSSA
- 1 star, 3 commits, created 2025-11-02, licence MIT
- What it does: ASL web app, Random Forest (100 trees, 37 classes, 42-dimension features), Flask, under 30 ms inference and about 20 FPS claimed, about 65% live accuracy claimed, prediction smoothing.
- Reuse: Random Forest + Flask + smoothing pattern and feature engineering.
- Avoid: ASL, not ISL; single-frame; it pins `mediapipe==0.10.9` with the legacy API — do not copy that pin.

**6. ISL-Connect / isl-gesture-recognition — Flask + sklearn ensemble (ISL, no licence)**

- URL: https://github.com/ISL-Connect/isl-gesture-recognition
- 1 star, 106 commits, created 2026-03-24, no licence listed
- What it does: React + TypeScript front end with browser MediaPipe, Flask backend, Voting Ensemble (Random Forest + ExtraTrees + Logistic Regression), rotation / scale-invariant features, Firebase Auth / Hosting. ISL alphabet and numbers, not word vocabulary.
- Reuse: ensemble idea, Flask `isl_api.py` + `train_model.py` pattern, feature-engineering notes.
- Avoid: no licence; React + Firebase is overkill and online — strip it and use plain Flask templates + SQLite for SignBridge's offline requirement.

**7. nicknochnack / ActionDetectionforSignLanguage — canonical 30-frame tutorial (concept only)**

- URL: https://github.com/nicknochnack/ActionDetectionforSignLanguage
- 506 stars, 289 forks, 3 commits, created 2021-06-16, no licence listed
- What it does: Action detection for sign language, 30-frame LSTM (TensorFlow / Keras), MediaPipe Holistic, tutorial notebooks and a trained model.
- Reuse (concept only): 30-frame sequence collection, LSTM architecture, probability visualisation and sentence logic.
- Avoid copying code: it is from 2021, unmaintained, uses legacy Holistic `mp.solutions` throughout, covers ASL actions not ISL, has no Flask and no licence.

**8. AI4Bharat / INCLUDE — authoritative ISL dataset code**

- URL: https://github.com/AI4Bharat/INCLUDE
- 43 stars, 32 forks, 30 commits, created 2021-03-04, licence MIT
- Reuse: keypoint-generation script structure (`generate_keypoints.py`) and train / test split files.
- Avoid building on it: 2021 code with old MediaPipe / TensorFlow. Use it as a data-preparation reference and cite it.

**9. AI4Bharat / OpenHands — pose pretraining library (reference only)**

- URL: https://github.com/AI4Bharat/OpenHands
- 141 stars, 167 commits, created 2021-05-20, licence Apache-2.0
- What it does: Pose-based sign language recognition library, 6 languages, 28 trained models, a large Indian sign language pretraining corpus, and an INCLUDE pose download (0.6 GB).
- Avoid as a dependency: its README states it is no longer actively maintained. Use it for pose-dataset standardisation and the pretraining idea only.

**10. suvajit-patra / sl-hwgat — FDMSE-ISL model code (reference only)**

- URL: https://github.com/suvajit-patra/sl-hwgat
- 10 stars, 27 commits, created 2024-07-18, licence MIT
- Reuse: metadata-generator and keypoint-extraction structure for FDMSE-ISL and INCLUDE.
- Avoid the model: a GPU graph-transformer using 192 frames, incompatible with CPU-only Flask goals.

**11. Uni-Creator / signBridge — same-name ISL system (do not reuse)**

- URL: https://github.com/Uni-Creator/signBridge
- 9 stars, 122 commits, created 2024-09-20, licence MIT
- What it does: Swin3D video transformer (76 ISL classes, 66.84% top-1 claimed), FastAPI + Flutter + Firebase.
- Avoid for SignBridge: a video transformer violates the CPU-only, under-500 ms, offline and Flask constraints, and the stack is different. Note the name collision (`signBridge` vs SignBridge) in your docs so the two are not confused. Treat it as prior art.

**12. dxtr1337 / ai_sign_language_translator — best Tasks API + pyttsx3 pattern (GPL, read don't fork)**

- URL: https://github.com/dxtr1337/ai_sign_language_translator
- 1 star, 51 commits, created 2026-09-08, licence GPL-3.0
- What it does: ASL fingerspelling desktop app (PySide6), MediaPipe Gesture Recognizer in LIVE_STREAM mode, a pyttsx3 `speaker.py`, sliding-window voting, interchangeable `.task` models, Python 3.10 / 3.12 CI and tests.
- Reuse (pattern): LIVE_STREAM + callback threading, the pyttsx3 speaker wrapper, sliding-window voting, `.task` checksum pinning.
- Avoid: GPL-3.0 is copyleft — do not copy code into a differently licensed project without a legal check. It is ASL alphabet only and a desktop app, not Flask.

**13. 7wyk / SIGNSPEAK-AI — avoid**

- URL: https://github.com/7wyk/SIGNSPEAK-AI---real-time-sign-language-translation
- 0 stars, 5 commits, created 2025-06-21, README claims MIT but no LICENSE file was found
- What it does: Flask + MediaPipe Holistic + scikit-learn Random Forest, WebRTC, JWT auth, Google Translate.
- Avoid: broken clone URL in its README, a virtual environment committed to the repo, no licence file despite the MIT claim, legacy Holistic API and online Translate. Do not use it; at most, read its Random Forest snippet.

**14. nateshmbhat / pyttsx3 — the offline TTS library (adopt)**

- URL: https://github.com/nateshmbhat/pyttsx3
- 2,536 stars, 358 forks, 314 commits, created 2017-06-24, licence MPL-2.0
- What it does: Offline text-to-speech for Python — SAPI5 on Windows, NSSpeech / AVSpeech on macOS, eSpeak on Linux; rate, volume and voice control.
- Reuse — this is the TTS choice:

```python
import pyttsx3
engine = pyttsx3.init()
engine.say(text)
engine.runAndWait()
```

- Pitfalls: `runAndWait()` blocks, so run TTS in a separate thread or queue so it never blocks the Flask or video loop. On Linux, install `espeak-ng` and `libespeak1`. Voice quality varies by operating system — test on the deployment machine. A maintained fork exists at https://github.com/thevickypedia/py3-tts (found via search / PyPI only, not live-verified) if upstream stalls.

### 9.2 Additional repos from the second draft (merged in)

These were found by the second PRD and were missing from the first list. Licences and maintenance were **not** live-verified to the same depth as Section 9.1 — check each repo's LICENSE file before copying anything, and treat no-licence repos as reference only.

| Repo | What it offers | How to use it in SignBridge |
| --- | --- | --- |
| https://github.com/AI4Bharat/INCLUDE | Official INCLUDE code: `generate_keypoints.py` extracts MediaPipe Hands and BlazePose keypoints, `runner.py` trains models including a transformer, with pre-trained models | Same as #8 above — study the keypoint format and augmentations; re-extract with your own code to avoid skew |
| https://github.com/aju22/Real-Time-ISL-Translation | ISL, MediaPipe pose keypoints into an LSTM, trained on INCLUDE (small repo, about 12 stars) | Reference for the real-time LSTM loop |
| https://github.com/MDSALMANSHAMS/Continuous-Indian-Sign-Language-Recognition | Six dynamic ISL signs, MediaPipe plus LSTM, data saved as .npy arrays | Reference for dynamic-sign data collection in .npy |
| https://github.com/Exploration-Lab/ISLTranslate | ISLTranslate dataset repo (31,222 pairs, CC-BY-NC 4.0), includes MediaPipe Holistic pose files | Future scope (sentence-level) only |
| https://github.com/A-01-hub/ISL (Sign Sarthi) | ISL web app: browser webcam, Flask `/process_frame`, Web Speech API, text-to-ISL animation | Reference for browser-to-Flask frame flow and TTS. It appears alphabet-oriented, so check before relying on it |
| https://github.com/hammadali1805/SignLink | Flask app with separate learn and translate modes and detected-sign endpoints | Borrow the Learn / Translate screen split, which matches SignBridge's structure |
| https://github.com/python-hacked/sign2text-opencv-tf | Flask, MediaPipe, pyttsx3 offline speech, English and Hindi voice handling, Docker camera passthrough | Borrow the pyttsx3 wiring and the Hindi-voice handling pattern |
| https://github.com/SohamPrajapati/sign-language-detector-flask-python | Minimal Flask plus MediaPipe plus Random Forest | Closest minimal example to the scikit-learn baseline; read it alongside #1 |

These mostly classify single frames or alphabets. Borrow the web plumbing and TTS wiring, not the recognition approach.

**Removed in this merge — `openhandtrack`:** the second draft recommended an "openhandtrack" PyPI package (claimed Apache-2.0, One-Euro smoothing, handedness handling). No PyPI page for that name could be found in a fresh search on 2 December 2026. It is removed from this PRD. Do not add it to `requirements.txt`. If you later find the real package page, evaluate it then as a new dependency.

### 9.3 Safe-to-reuse shortlist

| Need | Use this | Licence |
| --- | --- | --- |
| Flask + Random Forest skeleton and training CLI | Life-Experimentalist / SignLanguageDetector | Apache-2.0 |
| Flask + Random Forest latency and smoothing pattern | Bhanuveer / GLOSSA | MIT |
| INCLUDE data preparation and splits | AI4Bharat / INCLUDE | MIT |
| Honest signer-independent evaluation on INCLUDE-50 | Omega-127 / Indian-Sign-Language-Recognition | MIT |
| Offline TTS library | nateshmbhat / pyttsx3 | MPL-2.0 |

Study-only (no licence — learn the architecture, write your own code): GestureTalk, raghul178 / SIGN-LANGUAGE-DETECTION, ISL-Connect / isl-gesture-recognition, nicknochnack / ActionDetectionforSignLanguage, and the Section 9.2 repos until their licences are checked.

Reference-only: AI4Bharat / OpenHands, suvajit-patra / sl-hwgat, Uni-Creator / signBridge, dxtr1337 / ai_sign_language_translator (GPL-3.0).

Avoid: 7wyk / SIGNSPEAK-AI.

### 9.4 The composable starter — no single repo matches SignBridge

No repo was found that exactly matches Tasks API + 30-frame window + scikit-learn + Flask + ISL + SQLite + Learn module. Build SignBridge by composing these patterns in your own code:

1. SignLanguageDetector's Flask app + training CLI + Random Forest baseline.
2. raghul178's 30-frame `.npy` collection and wrist normalisation, rewritten on the Tasks API.
3. GestureTalk's sentence builder and stabilisation, with its 20-frame window changed to 30 and gTTS replaced by pyttsx3.
4. Omega-127's signer-split evaluation and debugging checklist.
5. pyttsx3 for speech, SQLite for storage, and no network calls in the inference path.

### 9.5 Papers to cite and benchmark against

Treat these as context, not as targets: many report accuracy under different (often signer-dependent) splits, and your signer-independent numbers will usually be lower. The percentages below are **self-reported by their authors** — do not use them as SignBridge targets.

- Srivastava et al., continuous ISL with MediaPipe Holistic and LSTM, reported 88.23% (arXiv 2411.04517).
- Velmathi and Goyal, ISL with MediaPipe Holistic, found CNN better for static signs and LSTM better for dynamic ones (arXiv 2304.10256). This supports the windowed approach and the Phase 2 model comparison.
- Rambhia et al., real-time ISL with deep LSTM, reported 91.5% (IJRASET 2023).
- Shah et al., ISL with LSTM, MediaPipe Holistic and Llama 3 for turning gloss into text (Atlantis Press). Relevant to future sentence-formatting work.
- Dataset papers: Sridhar et al. (INCLUDE, ACM MM 2020), Patra et al. (FDMSE-ISL, arXiv 2407.14224), Joshi et al. (CISLR, EMNLP 2022), Joshi et al. (ISLTranslate, Findings of ACL 2023), Joshi et al. (iSign, Findings of ACL 2024).


---

## 10. Non-functional requirements and acceptance criteria

### 10.1 Performance (PER, Must)

- PER-01: End-to-end processing runs at least 15 FPS (target 25–30 FPS) on the reference hardware.
- PER-02: Median latency from sign completion to the accepted word being displayed is at most 500 ms; 95th percentile at most 1000 ms.
- PER-03: Classifier inference takes at most 50 ms per window on CPU.
- PER-07: The application uses at most 1.5 GB RAM and does not require a GPU.

Should-level: UI interactions respond within 200 ms, speech starts within 1 second of pressing Speak, and startup including model loading takes at most 15 seconds.

### 10.2 Reliability, usability and accessibility

- REL-01 (Must): Runs continuously for 60 minutes without a crash and with memory growth below 20%.
- REL-04 (Must): Degrades gracefully — if detection fails the UI stays responsive; if TTS is unavailable, text mode continues.
- USA-01 (Must): A first-time user completes the sign-to-text-to-speech task within 5 minutes using only the onboarding, tested with at least 5 users.
- USA-03 (Must): Visual-first design — no critical information is conveyed by audio alone.
- ACC-01 (Must): Text and controls meet WCAG 2.1 AA contrast (at least 4.5:1 for normal text).
- ACC-04 (Must): No content flashes more than three times per second.
- ACC-06 (Must): Confidence and status do not rely on colour alone (numeric values and icons also).

### 10.3 Security, privacy and safety

- SEC-01 (Must): All processing is local; the server binds to 127.0.0.1 by default and does not send video, images or landmarks to external services.
- SEC-02 (Must): Raw video frames and images are not persisted; only a transient in-memory buffer is allowed.
- SEC-03 (Must): Stored sample data is landmark-only, pseudonymous and linked to a consent record.
- SEC-04 (Must): All user input and API payloads are validated and sanitised; rendered text is escaped to prevent XSS.
- SEC-06 (Must): The user can export and delete all locally stored data.
- SEC-08 (Must): Data collection from human participants uses informed consent (guardian consent for under-18 participants) and institutional ethics approval where required. In India, present the consent information in a language the participant understands (English / Hindi at minimum).
- SAF-01 to SAF-05 (Must): Show the interpreter disclaimer; Confirm mode is the default and only confirmed sentences are spoken; low-confidence results show "Not sure" rather than a guess; no more than one false word per minute on Idle / out-of-vocabulary movement over a 5-minute test; documentation states the system must not be the sole means of communication in emergency, medical or legal situations.

### 10.4 Legal, ethical and fairness (ETH, Must)

- ETH-01: Each sign and demonstration is validated by a qualified ISL source (ISLRTC dictionary, ISL teacher or Deaf signer) and the validation status is recorded per sign.
- ETH-03: Dataset licences and ISLRTC terms are respected and recorded in a licence register.
- ETH-05: Documentation and UI never claim full sign-language translation; the vocabulary-limited scope is stated.

### 10.5 Portability, maintainability and other NFR groups (summary)

The SRS defines nine NFR groups in full: **PER** (performance), **REL** (reliability), **USA** (usability), **ACC** (accessibility), **SEC** (security/privacy), **SAF** (safety), **POR** (portability — Windows primary, Linux/macOS best effort, one-command run), **MNT** (maintainability — pinned versions, semantic versioning for app and model, externalised UI strings, at least 70% unit-test coverage of non-UI modules) and **ETH** (ethics, above). Sections 10.1–10.4 expand the groups that gate release; the SRS remains the authority for the remaining IDs.

### 10.6 Accuracy evaluation protocol

- Splits are disjoint by signer (at least 2 unseen test signers). Never split random frames from the same video — near-identical frames leak between sets and inflate accuracy.
- Use signer-grouped k-fold on the training pool to select hyper-parameters; use the test set once.
- Report accuracy, per-class precision, recall and F1, macro-F1, confusion matrix, false-accept rate on Idle / out-of-vocabulary input, latency and FPS, and per-signer results.
- Repeat the test under normal, dim and bright lighting and with plain and cluttered backgrounds. Record the most confused sign pairs and use them to refine features or vocabulary choices.

### 10.7 Acceptance criteria

| ID | Criterion | Target |
| --- | --- | --- |
| AC-01 | Phase 1 vocabulary (10–15 signs), signer-independent test set | Accuracy and macro-F1 of at least 0.85 |
| AC-02 | Final vocabulary (about 25 signs), signer-independent test set | Accuracy of at least 0.80 and no class recall below 0.60 |
| AC-03 | Live trial with at least 3 signers not in the training data, normal indoor lighting | At least 75% of attempted signs recognised correctly at first attempt |
| AC-04 | Performance (PER-01 to PER-03) | At least 15 FPS; median latency 500 ms or less; inference 50 ms or less |
| AC-05 | False accepts on Idle / out-of-vocabulary movement (SAF-04) | No more than 1 false word per minute over 5 minutes |
| AC-06 | Lighting robustness | Accuracy in dim light within 15 percentage points of normal light, reported either way |
| AC-07 | Usability (USA-01, USA-02) | Task done in 5 minutes; SUS score of at least 70 |
| AC-08 | Requirements coverage | All Must requirements pass; no open critical or high defects |

Targets are proposed for a student prototype and shall be confirmed with the project guide after the Phase 1 baseline is measured.

### 10.8 Sample system test cases

| TC | Description | Expected result |
| --- | --- | --- |
| TC-01 | Start recognition with camera permission denied | Message with remedial steps; no crash |
| TC-02 | Perform each Phase 1 sign 10 times | Word shown with confidence; accepted only above threshold and stable |
| TC-03 | Hold hands out of frame for 30 s | No word accepted; guidance shown |
| TC-04 | Perform an unsupported sign | "Not sure" or Idle; no false word |
| TC-05 | Repeat the same sign continuously | Word accepted once per cooldown period |
| TC-06 | Confirm mode: press Speak with a pending word | Pending word not spoken |
| TC-07 | Unplug the camera, reconnect | Recovery within 5 s or a clear prompt |
| TC-08 | Replace a word with an alternative | Sentence updated; correction logged |
| TC-09 | Disable all TTS voices | Text mode with notice |
| TC-10 | Partner types a long Devanagari message | Displayed large, correctly rendered |
| TC-11 | Practise a sign, then reset progress | Result in 3 s; progress updated then cleared |
| TC-12 | Enable contribution, record, delete | Landmark-only file stored; deleted on request |
| TC-13 | Inspect disk after a session | No video or image files |
| TC-14 | Run 60 minutes continuously | No crash; memory growth below 20% |
| TC-15 | Keyboard-only use of non-camera functions | All reachable with visible focus |
| TC-16 | Run training twice with the same config | Identical metrics |

---

## 11. Risks and open issues

### 11.1 Risks

| ID | Risk | Likelihood / Impact | Mitigation |
| --- | --- | --- | --- |
| R1 | Dynamic signs separate poorly using hand landmarks alone | High / High | Windowed features, pose features, choose distinct signs, compare a sequence model |
| R2 | Domain gap between lab datasets and webcam use | High / Medium | Record own webcam data, augmentation, evaluate on webcam data |
| R3 | Too few signers; model overfits to team members | High / High | At least 5 signers, signer-independent splits, grouped cross-validation |
| R4 | Incorrect, non-standard or regional signs used | Medium / High | ISL expert validation (ETH-01), use ISLRTC resources; remember INCLUDE was recorded in Chennai — one region is not all of India |
| R5 | MediaPipe or library version changes break the build | Medium / Medium | Use Tasks API, pin versions, keep model files local |
| R6 | Real-time performance too low on weaker laptops | Medium / Medium | Lower resolution, frame skipping, lightweight model, CPU profiling |
| R7 | Lighting, background or camera differences reduce accuracy | High / Medium | Input guidance, augmentation, lighting tests |
| R8 | Dataset or ISLRTC licence restrictions | Medium / Medium | Check terms early, rely on own data, keep a licence register; most ISL datasets are CC-BY-NC |
| R9 | Train/serve skew gives good test but poor live results | Medium / High | Shared feature code (FR-FEAT-06), live trials |
| R10 | Misuse in critical situations | Low / High | Disclaimers, Confirm mode, documentation (SAF) |
| R11 | Scope creep and attractive UI without reliable recognition | High / High | MoSCoW priorities, phase gates tied to accuracy targets |
| R12 | Privacy complaints about camera use | Low / Medium | Local processing, camera indicator, consent, no video storage |

**Research risks to add to your plan:**

- Train/serve skew is the silent accuracy killer. Training on full isolated clips but serving on arbitrary sliding-window fragments produced near-random results in one ISL project, which abandoned sliding-window prediction for record-then-classify. Mitigate with one shared feature module for collection and inference, the same thresholds and normalisation in both paths, dead-frame trimming in both paths, and a push-to-recognise mode (FR-REC-11) as a fallback if continuous sliding-window recognition underperforms.
- Signer-independent results will be much lower than validation results. The clearest ISL evidence found was about 55% validation falling to 36.6% on unseen signers for a 50-sign task. Do not promise the Phase 1 target until you have measured it on held-out signers.
- The offline constraint is easily broken by borrowed code. Audit every borrowed `requirements.txt` and source file for online services (hosted TTS, translation APIs, Firebase, cloud auth) and remove them from the inference path.
- Licence hygiene: no-licence repos are all-rights-reserved; GPL-3.0 is copyleft; CISLR, ISLTranslate and iSign are non-commercial (CC-BY-NC family); the INCLUDE licence is unresolved (see Section 8.2). Keep the licence register from Phase 0.

### 11.2 Open issues (SRS Appendix A)

| # | Open item | Owner / needed by |
| --- | --- | --- |
| 1 | Validate the 25-sign candidate vocabulary and decide static / dynamic and one- / two-hand attributes | ISL reviewer, before Phase 1 training |
| 2 | Confirm access, format and licence of FDMSE-ISL, INCLUDE and ISLRTC dictionary material | ML lead, Phase 0 |
| 3 | Fix the Python version after checking MediaPipe wheel support | Backend lead, project start |
| 4 | Decide final capture design (browser frames to Python versus all-in-browser) after a latency prototype | CV lead, Phase 1 |
| 5 | Decide TTS route (pyttsx3 versus Web Speech API) and whether Hindi speech is in scope | Backend lead, Phase 3 |
| 6 | Confirm numeric acceptance targets with the project guide | Team lead, after Phase 1 |
| 7 | Identify Deaf or ISL-knowledgeable participants for testing; decide ethics approval need | Team lead, Phase 2 |
| 8 | Fill in team names, institution and guide on the cover page | Team lead |

### 11.3 Team roles and deliverables

| Role | Responsibility |
| --- | --- |
| Computer vision | Camera pipeline, MediaPipe integration, landmark features |
| Machine learning and data | Dataset, training, evaluation, model bundles |
| Front end and UX | Interface, accessibility, learning module, usability testing |
| Backend, integration and QA | Flask API, TTS, database, tests, packaging, documentation |

Deliverables: this SRS and a design document; source code with README; trained model bundle(s), dataset manifest and licence register; evaluation report with confusion matrix and fairness analysis; test report; user guide, developer guide, demonstration video and final presentation.

### 11.4 Future scope (out of Release 1.0)

- Continuous sign recognition and sentence-level translation that respects ISL grammar (research-level; ISLTranslate and iSign in Section 8.5 are the starting datasets).
- Facial-expression and other non-manual marker recognition using face and pose landmarks.
- Text-to-sign output using a signing avatar or video snippets.
- ISL fingerspelling and numbers; larger vocabulary using pre-training on large ISL datasets.
- Mobile and web-only deployment using on-device MediaPipe; progressive web app.
- More Indian languages for speech and UI (beyond English / Hindi); user-specific calibration.
- Co-design studies with Deaf communities and field trials in Indian hospitals, colleges and public-service counters.


---

## 12. Build steps — complete step-by-step plan

This is the build plan for SignBridge. Follow the steps in order. Do not move to the next phase until its gate criteria pass — a good-looking UI on top of unreliable recognition is the main failure mode for this project (Risk R11).

| Step | What you build | SRS phase | Estimated effort |
| --- | --- | --- | ---: |
| Step 0 | Research, vocabulary validation, dataset and licence checks | Phase 0 | 3–5 days (shared with Step 1 setup) |
| Step 1 | Project setup, pinned environment and repo structure | Phase 0 | Included above |
| Step 2 | Webcam + MediaPipe Tasks API landmark pipeline | Phase 1 | 7–10 days (Steps 2–5 together) |
| Step 3 | Shared feature extraction — wrist normalisation and 30-frame windows | Phase 1 | Included above |
| Step 4 | Data collection tool and your own dataset + Idle class | Phase 1 | Included above |
| Step 5 | Baseline classifier, signer-independent evaluation and model bundle | Phase 1 | Included above |
| Step 6 | Flask API + Translate screen with live recognition, confidence and stability filter | Phase 1–2 | Included above |
| Step 7 | Scale to about 25 signs — pose features, augmentation, sequence-model comparison | Phase 2 | 5–8 days |
| Step 8 | Sentence builder, offline TTS, reverse communication, feedback and correction | Phase 3 | 4–6 days |
| Step 9 | Learn and practise module, settings, onboarding, help, final testing, evaluation report and documentation | Phase 4–5 | 6–9 days (3–4 + 3–5) |
| **Total** |  | **Phases 0–5** | **22–35 working days** |

Estimates are planning figures from the SRS. Data collection and reaching the accuracy targets may take considerably longer.

### 12.1 Project structure

Create this structure in Step 1 and keep it for the whole project. The most important rule in it is `features.py`: one shared module used by both data collection / training and live inference.

```text
signbridge/
  app.py                    # Flask entry point — one command to run
  requirements.txt          # every dependency pinned
  config.yaml               # thresholds, window size, paths, vocabulary file
  models/
    hand_landmarker.task    # downloaded once, bundled for offline use
    pose_landmarker.task    # Phase 2 only
    bundles/
      v0.1.0/               # model file, label_map.json, feature_config.json,
                            # metrics.json, manifest_hash.txt
  signbridge/
    landmarks.py            # MediaPipe Tasks API wrapper
                            # (VIDEO for files, LIVE_STREAM for webcam)
    features.py             # SHARED: normalisation, distances, angles, windowing
    classifier.py           # common interface: RF / SVM / KNN, then LSTM
    stability.py            # confidence threshold, K-window stability, cooldown
    sentence.py             # sentence builder logic
    tts.py                  # pyttsx3 in its own thread / queue
    db.py                   # SQLite layer
  tools/
    collect_data.py         # FR-TRN-01 webcam collection tool
    extract_dataset.py      # FR-TRN-02 batch extraction from INCLUDE videos
    train.py                # FR-TRN-05/06/08 training + model bundle
    evaluate.py             # FR-TRN-07 metrics, confusion matrix, latency, FPS
  data/
    manifest.csv            # FR-TRN-03 one row per sample
    licence_register.md     # ETH-03 dataset and ISLRTC licences
    sequences/              # .npy landmark sequences, by label and signer
    quarantine/             # FR-FBK-05 contributed samples, unreviewed
  templates/
    index.html              # single-page app: Translate, Conversation,
                            # Learn, Settings, Help
  static/
    app.js
    styles.css
    strings.en.json         # UI-06 / MNT-07 externalised strings
    media/                  # Learn-module reference demonstrations
  tests/
    test_features.py
    test_stability.py
    test_sentence.py
    test_db.py
  docs/
    user-guide.md
    developer-guide.md
```

### Step 0 — Research, vocabulary validation, dataset and licence checks (Phase 0)

Do this before writing the recognition code.

- [ ] Validate the 25-sign candidate list against the ISLRTC dictionary at https://islrtc.nic.in/faq/ or with an ISL teacher / Deaf signer. Record for each sign: validated form, static or dynamic, one or two hands, validated by whom, and the source. Save this as your vocabulary file.
- [ ] Pick the Phase 1 subset of 10–15 visually distinct signs (suggested: Hello, Thank You, Yes, No, Help, Water, Food, Medicine, Doctor, Pain, I, Need).
- [ ] Start a licence register (`data/licence_register.md`). Enter ISLRTC (research / teaching / technology development, no resale or profiteering, acknowledgement required), INCLUDE (licence unresolved — see the next item), CISLR (CC-BY-NC), ISLTranslate (CC-BY-NC 4.0, 31,222 pairs), iSign (non-commercial, gated) and FDMSE-ISL (request-only, no open licence found).
- [ ] Download the INCLUDE metadata from https://huggingface.co/datasets/ai4bharat/INCLUDE and map all 25 SignBridge labels against its label list. Note which signs are missing — those are self-collect only.
- [ ] Re-check the INCLUDE licence on the Zenodo record at https://zenodo.org/records/4010759 before using or redistributing any INCLUDE data or a model trained on it. Record what the licence field actually says in the licence register.
- [ ] Send the FDMSE-ISL access request now (paper: https://arxiv.org/abs/2407.14224). Do not block Phase 1 on a reply. If you want CISLR for a coverage check, complete its gated-access agreement on Hugging Face in this step too.
- [ ] Confirm the acceptance targets in Section 10.7 with your project guide, or note that they will be confirmed after the Phase 1 baseline (Section 11.2, item 6).
- [ ] Draft the participant consent form (guardian consent for under-18s) and a pseudonym scheme (S01, S02…). Ask the guide whether institutional ethics approval is needed.
- [ ] Recruit at least 5 signers (10 preferred), from more than one region of India where possible, and at least one ISL-knowledgeable reviewer.
- [ ] Read the study-only repos in Section 9 for architecture: GestureTalk (end-to-end shape), raghul178 (30-frame collection), SignLanguageDetector (Flask + Random Forest skeleton), Omega-127 (what goes wrong with signer splits and sliding windows), SignLink (Learn/Translate split) and sign2text-opencv-tf (pyttsx3 + Hindi voice wiring). Write your own code from their patterns; do not copy no-licence code verbatim.

**Gate 0 — do not train until:** the Phase 1 vocabulary is validated and recorded, the licence register exists, the INCLUDE coverage map is done, the consent form is ready, and the capture design prototype is planned.

### Step 1 — Project setup and pinned environment (Phase 0)

- [ ] Install Python 3.11 and create a clean virtual environment.
- [ ] Create the project structure in Section 12.1 and initialise Git. Application and model versions follow semantic versioning (MNT-04).
- [ ] Write `requirements.txt` with every dependency pinned together: Flask, OpenCV, MediaPipe (a tested Tasks-API pin in the `>=0.10.14,<0.10.30` range is a starting point — verify it installs and imports in your clean environment), `protobuf`, `numpy`, `pandas`, `scikit-learn`, `matplotlib`, `pyttsx3` and `pytest`. Never leave MediaPipe unpinned. Do not add any package you cannot open and verify (see the removed `openhandtrack` note in Section 9.2).
- [ ] Download `hand_landmarker.task` once from the official MediaPipe models storage, verify its hash, and place it in `models/`. The app must work offline after this step.
- [ ] Add a startup self-check (FR-SYS-04): model file present, vocabulary loads, database opens — with an actionable error message if any check fails.
- [ ] Add `config.yaml` for the confidence threshold (default 0.80), stability windows (default 5), cooldown (default 1.0 s), window size (default 30) and all paths (MNT-05). No threshold or path is hard-coded.
- [ ] Write a README with the install steps: create the virtual environment, install `requirements.txt`, run with one command (POR-04).
- [ ] Run the latency prototype (SRS open issue 4): a page that sends 320x240 and 640x480 frames over WebSocket to a Python stub running HandLandmarker, measuring round trip and FPS on the weakest team laptop. Record the result — it decides the final capture design in Step 2.

**Gate 1:** a teammate can clone the repo, follow the README on a clean machine, and reach a health page (`GET /api/health`) that reports model, vocabulary and database as loaded — with the network disconnected.


### Step 2 — Webcam and MediaPipe landmark pipeline (Phase 1)

Build `signbridge/landmarks.py` and a throwaway preview page first. No classifier yet.

- [ ] Capture webcam frames with OpenCV `VideoCapture` for developer tools, and decide the browser capture design after the Step 1 latency prototype (Section 11.2, item 4): browser frames streamed to the Python backend over localhost is the SRS default (Decision D4), because landmarks must be computed in one place with one code path.
- [ ] Wrap the MediaPipe Hand Landmarker (Tasks API) using the patterns in Section 7.3: **`LIVE_STREAM` mode with `detect_async` and a result callback for the live webcam**, and `VIDEO` mode with `detect_for_video` only for batch extraction from files. Grep your code: no `mp.solutions` anywhere.
- [ ] Return per frame: 21 landmarks per hand in image coordinates, handedness, and a clear "no hand" marker for frames with no detection (FR-DET-01, FR-DET-04).
- [ ] Draw a toggleable skeleton overlay on the preview (FR-DET-03) with your own drawing code — do not rely on legacy drawing helpers.
- [ ] Handle the mirrored preview correctly: the preview may be selfie-style, but landmark geometry and handedness handling must stay consistent with training (FR-CAM-07). Document which convention you chose in `landmarks.py`.
- [ ] Add the Translate-screen basics now: live preview, a persistent "camera on" indicator (FR-CAM-06), start / pause / stop that releases the camera (FR-CAM-05), camera selection if more than one camera is present (FR-CAM-03), and a clear error message with remedial steps if permission is denied or the camera is busy (FR-CAM-02).
- [ ] Add input-quality guidance (FR-DET-05): hand out of frame, too dark, too far — as text plus icons, never colour alone.
- [ ] Add automatic recovery, or a clear prompt, within 5 seconds if the camera stream is interrupted (FR-CAM-08).
- [ ] Measure FPS on the reference hardware at 640x480. You need at least 15 FPS from this pipeline alone before adding classification (PER-01, FR-CAM-04).

**Gate 2:** the preview shows both hands' skeletons smoothly at 15+ FPS, "no hand" is handled without errors, and unplugging / reconnecting the camera recovers within 5 seconds (TC-01, TC-07).

### Step 3 — Shared feature extraction: normalisation and 30-frame windows (Phase 1)

Build `signbridge/features.py`. This single module is used by the collection tool, the training script and live inference. Nothing else in the project computes features (FR-FEAT-06).

- [ ] Normalise each frame: subtract the wrist landmark (translation), then divide by a scale reference such as hand size (scale), so features do not depend on position or distance (FR-FEAT-01).
- [ ] Order hands consistently (for example sorted by handedness) and zero-pad a missing hand to a fixed 126 values per frame (2 hands × 21 landmarks × 3 coordinates).
- [ ] Add per-frame derived features (FR-FEAT-02): selected inter-landmark distances (for example fingertip-to-fingertip and fingertip-to-wrist) and finger-joint angles.
- [ ] Build the temporal window (FR-FEAT-03): a deque of the last 30 frames, with frame-to-frame velocity features appended for dynamic signs. Window size comes from `config.yaml`.
- [ ] Handle missing hands inside a window (FR-FEAT-05): interpolate or zero-fill up to a configurable proportion (default 30% of frames) and reject the window beyond it. Trim dead frames (long runs with no hand) the same way in collection and in serving.
- [ ] Support left- and right-dominant signers (FR-FEAT-04) with mirroring augmentation or handedness normalisation — pick one, document it, and apply it in both paths.
- [ ] Save the exact feature configuration (window size, feature list, normalisation version) into every model bundle, and load it from the bundle at serving time.
- [ ] Write unit tests for normalisation, windowing, missing-hand handling and mirroring. Feature extraction must take at most 10 ms per frame on the reference hardware, excluding landmark detection (FR-FEAT-07).

**Gate 3:** the same recorded landmark sequence produces byte-identical features from the training path and from the live path, and the feature unit tests pass.

### Step 4 — Data collection tool and your own dataset, plus the Idle class (Phase 1)

Build `tools/collect_data.py` (FR-TRN-01). Your own webcam data is your primary dataset — public datasets are supplementary (DAT-02, DAT-03).

- [ ] Collection flow per sample: choose the label, show a countdown, show the label prompt, record one sign, save the landmark sequence as `.npy` through `features.py`. Record signer ID, session ID and camera / lighting metadata with every sample.
- [ ] Recruit at least 5 signers (10 or more preferred). Get informed consent before recording anyone (guardian consent for under-18 participants) and use pseudonymous signer codes only — no names, no faces, no raw video stored (DAT-07, SEC-03, SEC-08).
- [ ] Collect at least 20 samples per sign per signer for the Phase 1 subset, varied across lighting (normal, dim, bright), background (plain, cluttered) and camera position.
- [ ] Collect the Idle / No-sign class with at least as many samples as the average vocabulary class (DAT-05): rest poses, hands in lap, transitions between signs, scratching, typing, holding a phone, and other unrelated movement.
- [ ] Write one row per sample to `data/manifest.csv` (FR-TRN-03): sample ID, label, signer ID, session ID, source (own / public), licence, date and quality flag.
- [ ] Optional, in parallel: write `tools/extract_dataset.py` (FR-TRN-02) to batch-extract landmarks from INCLUDE videos (VIDEO mode) into the same `.npy` format, or take the hand landmarks from the derived landmark set in Section 8.2 and resample 60 → 30 frames. Keep the source and licence of every extracted sample in the manifest.
- [ ] Review collected samples by replaying their landmark skeletons; delete or relabel bad samples before training (FR-TRN-09).

**Gate 4:** the manifest covers the full Phase 1 subset plus Idle, from at least 5 signers, with at least 20 samples per sign per signer, and no video files exist anywhere in `data/` (TC-13).

### Step 5 — Baseline classifier, signer-independent evaluation and model bundle (Phase 1)

Build `tools/train.py` and `tools/evaluate.py`. The baseline is scikit-learn on flattened windows. No LSTM yet.

- [ ] Split by signer, never by frame or by random clip shuffle (FR-TRN-04): train, validation and test signers are disjoint, with at least 2 unseen test signers. Use `GroupKFold` grouped by signer for hyper-parameter selection (FR-TRN-10).
- [ ] Flatten each window for the baseline: 30 frames × 126 values = 3,780 features. If the flattened model underperforms, add per-window mean and standard-deviation features before reaching for a deep model.
- [ ] Train Random Forest, SVM and KNN behind one common classifier interface (FR-REC-10) and compare them on the validation signers only.
- [ ] Make training reproducible (FR-TRN-05): fixed random seeds, a training config file, and logged library versions. Running training twice with the same config must give identical metrics (TC-16).
- [ ] Add augmentation as a selectable option (FR-TRN-06): mirroring, small rotation / scale / jitter, speed variation and frame dropout.
- [ ] Evaluate once on the test signers with `tools/evaluate.py` (FR-TRN-07): accuracy, per-class precision / recall / F1, macro-F1, confusion matrix as an image and a CSV, inference latency, FPS, and the false-accept rate on Idle and out-of-vocabulary movement.
- [ ] Save the winner as a versioned model bundle (FR-TRN-08): model file, `label_map.json`, `feature_config.json`, `metrics.json` and a hash of the training manifest. The app loads everything from the bundle — changing the vocabulary must need only retraining and replacing the bundle, not a code change (FR-REC-08).
- [ ] Record per-signer, per-handedness and per-lighting results, and list the most confused sign pairs. If a sign pair is hopelessly confused, take that evidence back to Step 0 and swap in a more distinct sign.

**Gate 5 — Phase 1 accuracy gate:** on the signer-independent test set, accuracy and macro-F1 are at least 0.85 for the Phase 1 vocabulary (AC-01), classifier inference is at most 50 ms per window (PER-03), and the confusion matrix is saved with the bundle. If the gate fails, collect more signers and data or shrink the vocabulary — do not proceed to UI polish.

### Step 6 — Flask API and Translate screen with live recognition (Phase 1–2)

Connect the pipeline to the browser. This is where recognition becomes a product.

- [ ] Implement the localhost API from Section 7.4 in Flask, bound to 127.0.0.1 only (SEC-01). Validate and sanitise every payload, and escape all rendered text (SEC-04).
- [ ] Stream frames (or landmark windows) from the browser to the backend and return: predicted label, confidence, top-3 alternatives and an accepted flag.
- [ ] Build the stability filter in `signbridge/stability.py` (FR-REC-03, FR-REC-04): accept only if confidence is at or above the threshold from `config.yaml` (default 0.80) and the same label wins K consecutive windows (default 5); then apply the cooldown (default 1.0 s) unless the hands left the frame or returned to Idle. Otherwise display "Not sure" (SAF-03).
- [ ] Show, in real time on the Translate screen: the current label, a confidence bar plus its numeric value, the top-3 alternatives, and the pending word with Confirm / Reject in Confirm mode (default). The accepted word must appear within 500 ms of sign completion (FR-REC-07, PER-02).
- [ ] Add push-to-recognise mode (FR-REC-11) — a countdown plus a short attempt window — as an alternative to continuous recognition. If continuous sliding-window recognition proves unreliable in live trials, make push-to-recognise the primary mode and say so in the user guide. This is a known failure point; see the train/serve skew note in Section 11.1.
- [ ] Add the sentence bar in its basic form now (full sentence builder is Step 8): confirmed words as chips, Delete last, Clear, and Undo (FR-SEN-01 to FR-SEN-03).
- [ ] Add the Settings essentials that recognition depends on: camera selection, confidence threshold, Confirm / Auto mode, and a reset to defaults. Show the active model version and vocabulary size in Settings / About (FR-REC-09).
- [ ] Add the first-run consent and onboarding screen (FR-SET-01): camera use, local processing, what is stored and the vocabulary limitation. The camera stays off until the user accepts.
- [ ] Run a live trial with at least 3 signers who are not in the training data, in normal indoor lighting, and count first-attempt successes.

**Gate 6:** live trial first-attempt success is on track for AC-03 (at least 75%), end-to-end processing is at least 15 FPS with median latency at most 500 ms (AC-04), hands held out of frame for 30 seconds produce no accepted word (TC-03), and an unsupported sign produces "Not sure" or Idle, not a false word (TC-04).


### Step 7 — Scale to about 25 signs: pose features, augmentation, sequence model (Phase 2)

Only start this step after Gate 5 and Gate 6 pass on the Phase 1 subset.

- [ ] Extend data collection to the full 25-sign vocabulary, following the Step 4 rules for every new sign: at least 5 signers, at least 20 samples per sign per signer, varied lighting and backgrounds, and fresh Idle samples that include the new signs' transitions.
- [ ] Add pose features (FR-DET-06): load the Pose Landmarker, extract shoulders, elbows and a nose / face reference, and extend `features.py` so hand position relative to the face and torso becomes a feature. Keep the same shared-module rule — update collection, training and serving together, and bump the feature-config version in the bundle.
- [ ] Turn on the augmentation set from Step 5 and re-measure. Report accuracy per signer, handedness, lighting and background (ETH-04).
- [ ] Add input guidance tests (normal, dim, bright lighting; plain, cluttered backgrounds) and run the 5-minute idle test for false accepts (SAF-04).
- [ ] Now, and only now, compare a sequence model (LSTM, GRU or 1D-CNN) on the same signer-independent split, behind the same classifier interface. Promote it only if it beats the scikit-learn baseline on the held-out signers — not on validation alone.
- [ ] Re-run the full evaluation (Step 5) and save a new versioned model bundle. Keep the previous bundle so you can roll back.
- [ ] Identify Deaf or ISL-knowledgeable participants for the Phase 4 usability test, and decide whether ethics approval is needed (Section 11.2, item 7).

**Gate 7 — final vocabulary gate:** on the signer-independent test set, accuracy is at least 0.80, no class recall is below 0.60 (AC-02), Idle / out-of-vocabulary movement produces no more than 1 false word per minute over a 5-minute test (AC-05), and dim-light accuracy is within 15 percentage points of normal light (AC-06).

### Step 8 — Sentence builder, offline TTS, reverse communication, feedback (Phase 3)

- [ ] Finish the sentence builder (FR-SEN): replace any word from its top-3 alternatives or the full vocabulary (FR-SEN-04), an on-screen vocabulary picker as a manual fallback (FR-SEN-05), click any word chip to delete or replace it (FR-SEN-06), optional rule-based formatting for display and speech while preserving the raw gloss sequence (FR-SEN-07), one-tap quick phrases (FR-SEN-08), a session history of at least the last 50 sentences (FR-SEN-09), and a configurable maximum sentence length (default 30 words) with a visible warning (FR-SEN-10).
- [ ] Add offline TTS in `signbridge/tts.py` with pyttsx3 (FR-TTS): Speak speaks the current sentence, Stop / mute works at any time, and rate, volume and voice are adjustable. Run pyttsx3 in its own thread or queue — `runAndWait()` blocks and must never stall the video or Flask loop. Show the visual speaking indicator and the spoken text while speaking (FR-TTS-06). If no voice is available, show a notice and continue in text-only mode (FR-TTS-08). Never speak an unconfirmed or low-confidence word in Confirm mode (FR-TTS-09). Do not add gTTS or any online speech service.
- [ ] Build the Conversation screen (FR-REV): partner text box submitted with Enter or a button, large high-contrast display (default at least 32 px, adjustable), full-screen show-message mode, a two-sided conversation log with distinct labels and timestamps, editable quick replies (English and Hindi), a visual new-message alert, clear history, and Unicode input including Devanagari.
- [ ] Add feedback and correction (FR-FBK): flag any recognised word as wrong and pick the correct label; log timestamp, predicted label, corrected label, confidence, model version and session ID to SQLite. Add the opt-in sample contribution flow (off by default, explicit consent, landmark sequences only) writing to `data/quarantine/`, plus CSV export of feedback logs and delete-all for logs and contributed samples. Nothing enters training without developer review, and there is no automatic online learning.
- [ ] Decide and document the TTS route and whether Hindi speech is in scope (Section 11.2, item 5). Hindi works only where an operating-system voice is installed — test on the target machine in India and state the result in the user guide.

**Gate 8:** pressing Speak with a pending, unconfirmed word speaks nothing (TC-06); with all TTS voices disabled the app continues in text mode with a notice (TC-09); a long Devanagari partner message renders correctly in large text (TC-10); replacing a word updates the sentence and writes a correction log row (TC-08).

### Step 9 — Learn module, settings, final testing, evaluation and documentation (Phases 4–5)

**Learn and practise (Phase 4)**

- [ ] Build the Learn catalogue (FR-LRN-01): all supported signs grouped by category, with search and filter.
- [ ] Create a sign page for every sign (FR-LRN-02): a reference demonstration (video, animation or image sequence), a text description, the category and an example use. Record demonstrations with the consent of an ISL expert or Deaf signer, or use licensed material with attribution (FR-LRN-03). Use the ISLRTC dictionary as the form reference and acknowledge ISLRTC as its terms require. Do not redistribute ISLRTC videos.
- [ ] Add practice mode (FR-LRN-04, FR-LRN-05): the learner picks a sign, sees a countdown and an attempt window (default 5 s) with the live landmark overlay, performs the sign, and gets recognised / not recognised with confidence within 3 seconds, plus a hint and a replay option after a failed attempt (FR-LRN-08).
- [ ] Add quiz mode (FR-LRN-06): N random signs (default 10) from selected categories, with a score summary.
- [ ] Store progress locally in SQLite (FR-LRN-07): per-sign attempts, successes and last-practised time, with an overall progress view and a reset option (FR-LRN-11). Browsing and watching demonstrations must work without a camera (FR-LRN-10).
- [ ] State on the Learn landing page that it is a supplementary aid, not a substitute for formal ISL instruction (FR-LRN-12).

**Settings, onboarding and help (Phase 4)**

- [ ] Complete Settings (FR-SET-02, FR-SET-05): camera, confidence threshold, Confirm / Auto mode, speech options, font size, theme (light, dark, high contrast), UI language (English; Hindi optional), contribution consent, and data export / delete. Settings persist between sessions and can be reset to defaults.
- [ ] Write the "How to use" tutorial (FR-SET-03): camera position, distance, lighting, background and keeping both hands in frame.
- [ ] Finish the About page (FR-SET-04, FR-SET-06): application version, model version, vocabulary size, latest measured accuracy, known limitations, third-party licences, dataset acknowledgements, and the notice "SignBridge is an assistive aid and not a replacement for qualified human ISL interpreters." The same notice appears in the footer.
- [ ] Check accessibility before the usability test: WCAG 2.1 AA contrast, keyboard operation of all non-camera functions with visible focus and shortcuts for Confirm, Delete, Clear and Speak, text resizable to 200%, semantic HTML with ARIA labels, and no status conveyed by colour or sound alone (ACC-01 to ACC-07, USA-03).

**Testing, evaluation and documentation (Phase 5)**

- [ ] Run the full test-case set TC-01 to TC-16 from Section 10.8 and record pass / fail for each. Unit-test coverage is at least 70% of non-UI Python modules (MNT-03).
- [ ] Run the performance and soak tests: at least 15 FPS, median latency at most 500 ms, inference at most 50 ms per window, startup at most 15 seconds, at most 1.5 GB RAM, and a 60-minute continuous run with memory growth below 20% (PER-01 to PER-07, REL-01, TC-14).
- [ ] Run the privacy checks: inspect the disk after a session and confirm no video or image files were written (TC-13); confirm the server binds only to 127.0.0.1; run a dependency vulnerability check (for example `pip-audit`) on the pinned requirements (SEC-05).
- [ ] Run the usability test with at least 5 users, including Deaf or hard-of-hearing participants where possible: first-time users complete sign-to-text-to-speech within 5 minutes using only the onboarding, and the SUS score is at least 70 (AC-07, USA-01, USA-02, ETH-02). Document their feedback.
- [ ] Produce the final evaluation report from `tools/evaluate.py`: accuracy, per-class precision / recall / F1, macro-F1, confusion matrix (image and CSV), the most confused sign pairs, per-signer and per-lighting results, latency and FPS — all tied to the shipped model bundle version.
- [ ] Check dim-light robustness: accuracy in dim light within 15 percentage points of normal light, reported either way (AC-06).
- [ ] Write the final documentation: user guide (supported-sign list, limitations, troubleshooting), developer guide (installation, configuration, data collection, training, evaluation, API reference), and a quick-start guide. State plainly in all of them that the system recognises a limited vocabulary of isolated signs, is not continuous sign-language translation, and must not be the sole means of communication in emergency, medical or legal situations (ETH-05, SAF-05).
- [ ] Prepare the demonstration video and final presentation, and fill in the team names, institution and guide on the SRS cover page (Section 11.2, item 8).

**Gate 9 — release gate:** all Must requirements pass with no open critical or high defects (AC-08), Gates 5–8 still pass on the shipped model bundle, the evaluation report and both guides are written, and the interpreter disclaimer appears in the footer, the About page and the user guide.

### 12.2 Suggested first-week sprint

| Day | Task |
| --- | --- |
| 1 | Repo, Python 3.11 venv, install MediaPipe, run the official hand landmarker example |
| 2 | Vocabulary shortlist plus ISLRTC check, start licence register |
| 3 | Latency prototype (browser to WebSocket to Python) |
| 4 | Landmark extractor and feature module with unit tests |
| 5 | Data collection tool, record the first signer |
| 6–7 | Record more signers, first baseline training and confusion matrix |

### 12.3 Definition of done for the whole project

SignBridge is done when a Deaf signer who has never seen the app can, on the reference laptop with the network disconnected: accept the consent screen, perform a Phase 1 sign, see the correct word with its confidence, correct it if it is wrong, build a short sentence such as "I NEED DOCTOR", have only the confirmed sentence spoken aloud, read a partner's typed reply in large text, and practise a sign in the Learn module — while no video file is written to disk at any point.

---

## Appendix A. Corrections applied in this merged version

This appendix is the audit trail for the merge. Each item was in one of the two source drafts; the "Merged PRD" column is what this document now says, and why.

| # | Claim in a source draft | Problem | Merged PRD (corrected) |
| --- | --- | --- | --- |
| 1 | CISLR licence is "afl-3.0" | Wrong. The ISLTranslate README states CISLR follows CC-BY-NC, and the paper and secondary sources agree. AFL-3.0 is a permissive software licence and would have allowed commercial use that CC-BY-NC forbids. | CISLR is **CC-BY-NC** — non-commercial, credit required (Section 8.3). |
| 2 | "Use VIDEO mode for batch extraction and the same code for live frames" | Misleading. VIDEO mode is for video files; live webcam frames need LIVE_STREAM with `detect_async` and a callback. Running live frames through VIDEO mode breaks timestamp and async handling. | Batch = **VIDEO / `detect_for_video`**; live = **LIVE_STREAM / `detect_async`**. Only the feature code around the landmarker is shared (Section 7.3). |
| 3 | ISLTranslate is "about 30k" pairs in one section and "about 31k" in another | Self-contradiction inside one document, caused by the repo README saying 30k while the paper says 31k. | One number everywhere: **31,222 pairs** (the paper's exact count), with the README rounding explained once (Section 8.5). |
| 4 | `openhandtrack` on PyPI is a usable Apache-2.0 HandLandmarker wrapper | Unverified. A fresh PyPI / web search on 2 December 2026 found no such package page. Depending on it would break Step 1. | **Removed** as a dependency and as a recommendation. Noted as removed, with the condition for re-adding it (Section 9.2). |
| 5 | "INCLUDE was recorded in Chennai" — flagged unverified in review | The review could not verify it at the time, but the claim itself is true: dataset descriptions state the videos were recorded with Deaf students of St. Louis School for the Deaf, Adyar, Chennai. | **Kept, now sourced**, and kept as a regional-variation warning: one city's signing is not all of ISL (Section 8.2). |
| 6 | "ISLRTC Dictionary is free on YouTube / DIKSHA" | Too loose. Free to watch is not free to download, reuse or redistribute. ISLRTC's terms allow research / teaching / technology use with acknowledgement and no resale or profiteering. | Wording corrected to ISLRTC's actual terms; explicit "do not scrape, bulk-download or redistribute" rule (Section 8.6). |
| 7 | Holistic Landmarker availability for Python — suspected error in review | Checked: it is **not** an error. MediaPipe Tasks does document a Holistic Landmarker for Python. | Kept as correct, but SignBridge still uses Hand + Pose per the SRS, for CPU / latency reasons (Section 7.3). |
| 8 | Paper accuracy figures (88.23%, 91.5%, etc.) presented alongside targets | Those numbers are self-reported, mostly not signer-independent, and read as targets if placed next to AC-01 / AC-02. | Moved to a clearly labelled "context, not targets" list (Section 9.5). SignBridge targets remain AC-01 to AC-08 only. |
| 9 | INCLUDE licence stated differently by different mirrors | CC BY 4.0 vs CC BY-NC-SA 4.0 conflict, and the Zenodo primary source could not be read (HTTP 403) during research. | Marked **unresolved** in the text; commercial use treated as not cleared until the Zenodo licence field is read in Phase 0 (Section 8.2). |
| 10 | Missing from one or both drafts | First draft lacked CISLR / iSign / ISLTranslate detail and the SignLink / sign2text / aju22 repos. Second draft lacked the full 25-sign table, Phase 1 subset, full API list, SQLite schema and the full NFR groups. | All merged in: datasets in Section 8, extra repos in Section 9.2, 25 signs in Section 5, API in Section 7.4, schema in Section 7.5, NFR groups in Section 10. |

**Still unresolved (stated openly, not hidden):** the INCLUDE licence (item 9); the exact iSign licence text behind its gated access; FDMSE-ISL access and licence (request-only); and the licences of the Section 9.2 repos, which must be checked on their LICENSE files before any code is reused.

---

## Appendix B. Sources

**Source document**

- SignBridge Software Requirements Specification v1.0, 26 November 2026 (project file: `SignBridge_SRS.pdf`). Pages 3–4 are scanned images and could not be text-extracted.

**India — official and primary sources**

- Census of India 2011 — 50,72,914 people with a hearing disability (about 50 lakh), as cited by ISLRTC: https://islrtc.nic.in/about-department/about-islrtc/
- ISLRTC — fewer than 300 certified ISL interpreters in India; ISL dictionary of 10,000 terms (3rd edition, February 2021): https://islrtc.nic.in/faq/ and https://islrtc.nic.in/about-department/about-islrtc/
- Rights of Persons with Disabilities Act, 2016, and Digital Personal Data Protection Act, 2023 — Government of India (referenced for context in Section 2; read the Acts themselves before making any compliance claim).

**Official documentation and datasets**

- [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)
- [MediaPipe Python setup](https://developers.google.com/edge/mediapipe/solutions/setup_python)
- [MediaPipe Solutions guide — legacy API end of support](https://developers.google.com/edge/mediapipe/solutions/guide)
- [FDMSE-ISL paper (arXiv:2407.14224)](https://arxiv.org/abs/2407.14224)
- [FDMSE-ISL journal version](https://link.springer.com/article/10.1007/s10044-025-01529-3)
- [INCLUDE metadata on Hugging Face](https://huggingface.co/datasets/ai4bharat/INCLUDE)
- [INCLUDE on Zenodo (record 4010759)](https://zenodo.org/records/4010759)
- [INCLUDE paper (DOI)](https://doi.org/10.1145/3394171.3413528)
- [ISLTranslate repo — CISLR CC-BY-NC statement and dataset description](https://github.com/exploration-lab/isltranslate/blob/HEAD/README.md)
- [ISLTranslate paper (arXiv:2307.05440) — 31,222 pairs](https://arxiv.org/abs/2307.05440v1)
- [iSign paper (arXiv:2407.05404) — 118,228 pairs](https://arxiv.org/pdf/2407.05404)
- [Silent Voice derived landmarks on IEEE DataPort](http://ieee-dataport.org/documents/silent-voice-mediapipe-holistic-landmark-tensors-261-indian-sign-language-words-derived)
- [ISLRTC FAQ and dictionary terms](https://islrtc.nic.in/faq/)

**GitHub repositories**

All repository URLs, stars and licences are listed with their verdicts in Section 9. Research for Section 9.1 was verified live on GitHub and the official documentation sites on 1 December 2026. Section 9.2 repos came from the second draft and were not live-verified to the same depth — check their LICENSE files before reuse. The `openhandtrack` package named in the second draft could not be found on PyPI on 2 December 2026 and has been removed (Appendix A, item 4).
