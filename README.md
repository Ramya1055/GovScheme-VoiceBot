# Voice Eligibility Assistant for Indian Government Schemes

## Overview

This project is a voice-first assistant that helps a user discover potentially eligible Indian government schemes.

The assistant:
- takes spoken responses from the user,
- converts speech to transcript in the browser,
- extracts structured profile entities (`age`, `occupation`, `income`) using Gemini (with a rule fallback),
- applies a rule-based eligibility engine on the local scheme dataset,
- and explains results in the selected language.

The design intentionally combines **LLM-based NLP extraction** with a **deterministic rule engine** for predictable final matching.

---

## Core Features

- **Voice Input (Browser Speech Recognition)**
  - Uses Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) for transcript capture.
  - Recognition language is synchronized with selected app language.

- **Gemini-based Entity Extraction**
  - Backend calls Gemini model (`gemini-2.5-flash`) to extract:
    - `age`
    - `occupation`
    - `income` (numeric INR, e.g. `2 lakh -> 200000`)
  - Expects strict JSON output.

- **Rule-based NLP Fallback**
  - If Gemini fails/unavailable/returns invalid JSON, backend and frontend have fallback extraction logic.
  - Demo-visible status is shown in UI:
    - `AI extraction: Gemini`
    - `AI extraction: Rule fallback`

- **Stage-based Conversational Flow**
  - `choose_language -> ask_age -> ask_occupation -> ask_income -> done`
  - If one transcript contains multiple entities, already-filled stages are skipped automatically.

- **Rule-based Eligibility Engine**
  - Final eligibility matching is not delegated to Gemini.
  - Matching is done by deterministic keyword/rule logic over the scheme dataset.

- **Multilingual Support**
  - Supported languages: English (`en`), Hindi (`hi`), Telugu (`te`), Tamil (`ta`)
  - Selected language controls:
    - prompts on UI
    - speech synthesis voice (`speechSynthesis`)
    - speech recognition language
    - final explanation generation language

---

## Tech Stack

- **Frontend:** React + Vite
- **Backend:** Node.js + Express
- **Dataset:** `backend/cleaned_schemes.json`
- **NLP/LLM:** Google Gemini API (`gemini-2.5-flash`)
- **Voice:**
  - Speech-to-text: Browser Web Speech API
  - Text-to-speech: Browser Speech Synthesis API

---

## High-Level Working Flow (Viva-Friendly)

1. User opens Voice Assistant.
2. App first shows language selection page.
3. User selects language and starts interaction.
4. Assistant asks stage-based questions.
5. User speaks; browser converts audio to transcript.
6. Frontend sends transcript to backend `POST /ai/extract`.
7. Backend asks Gemini for structured JSON extraction.
8. If Gemini fails, backend uses rule fallback extractor.
9. Frontend merges extracted fields into profile state.
10. If any fields are still missing, assistant asks only the next required question.
11. Once all fields are available, frontend runs rule-based `eligibilityEngine`.
12. Frontend calls `POST /ai/explain` for short multilingual explanation.
13. UI shows:
    - transcript,
    - extracted normalized values,
    - matched schemes,
    - explanation,
    - AI mode (`Gemini` vs `Rule fallback`).

---

## NLP Components (Detailed)

### 1) Entity Extraction (LLM + Rules)

**Target schema**
```json
{
  "age": 34,
  "occupation": "farmer",
  "income": 200000
}
```

**Normalization ideas used**
- Numeric age within expected human range.
- Occupation normalized to existing categories used by rule logic:
  - `student`, `farmer`, `worker`, `unemployed`, `professional`, `business`
- Income normalized to annual INR amount:
  - `"2 lakh"`, `"2 lakhs"` -> `200000`
  - `"1.5 crore"` -> `15000000`
  - numeric strings parsed when possible.

### 2) Why Gemini + Rule Hybrid?

- Gemini handles free-form multilingual user language better than pure regex.
- Rule fallback prevents hard failure and supports deterministic demos.
- Eligibility is rule-based for consistency and explainability.

### 3) Eligibility Engine

The eligibility engine checks profile attributes against text/tags/metadata from schemes:
- age-related patterns,
- occupation-related categories,
- income band handling from numeric income,
- welfare/support fallback if no strong matches.

This keeps recommendation behavior stable and auditable.

---

## API Endpoints

### `POST /ai/extract`

Extracts structured user entities from transcript text.

**Request body**
```json
{
  "text": "I am 32 years old, I am a farmer, my income is 2 lakh",
  "language": "en"
}
```

**Response (Gemini success)**
```json
{
  "extracted": {
    "age": 32,
    "occupation": "farmer",
    "income": 200000
  },
  "usedGemini": true
}
```

**Response (fallback path)**
```json
{
  "extracted": {
    "age": 32,
    "occupation": "farmer",
    "income": 200000
  },
  "usedGemini": false,
  "error": "..."
}
```

---

### `POST /ai/explain`

Generates a short final explanation in selected language based on user data + matched schemes.

**Request body**
```json
{
  "userData": {
    "age": 32,
    "occupation": "farmer",
    "income": 200000
  },
  "schemes": [
    {
      "scheme": { "id": "x", "scheme_name": "..." },
      "reasons": ["farmer"]
    }
  ],
  "language": "te"
}
```

**Response**
```json
{
  "explanation": "...",
  "usedGemini": true
}
```

---

## Environment Setup

Create `.env` in project root (already done in your setup):

```env
GEMINI_API_KEY=your_key_here
```

Optional:
```env
PORT=3001
```

> Keep API key only on backend. Do not expose it in frontend code.

---

## How To Run

Open two terminals:

### 1) Backend
```bash
cd backend
npm install
npm run dev
```

### 2) Frontend
```bash
cd frontend
npm install
npm run dev
```

Frontend runs on Vite dev server and proxies API calls to backend (as configured in frontend setup).

---

## Project Structure

```text
nlp/
  backend/
    server.js                 # Express API routes
    geminiService.js          # Gemini call + safe JSON parsing
    cleaned_schemes.json      # Processed scheme dataset
  frontend/
    src/pages/VoiceAssistant.jsx      # Main stage flow + UI
    src/utils/entityExtractor.js      # Rule-based extractor fallback
    src/utils/eligibilityEngine.js    # Rule-based scheme matching
    src/hooks/useSpeech.js            # TTS / STT helpers
    src/api.js                        # Frontend API calls
```

---

## Notes for Demo / Viva

- The architecture is intentionally **modular**:
  - speech capture (client),
  - NLP extraction (Gemini + fallback),
  - eligibility decision (rules),
  - explanation generation (Gemini).
- This separation allows:
  - deterministic eligibility output,
  - explainable extraction behavior,
  - resilience when LLM is unavailable.
- Live UI indicator (`AI extraction: Gemini` or `Rule fallback`) demonstrates reliability behavior clearly.

---

## Known Limitations / Future Improvements

- Browser speech recognition accuracy depends on microphone and browser support.
- Occupation taxonomy is fixed to existing rule categories.
- Eligibility rules are keyword-driven, not legal-grade verification.
- Could be improved with:
  - richer occupation ontology,
  - state-specific scheme constraints,
  - confidence scores per extracted entity,
  - audit logs for explainability.

