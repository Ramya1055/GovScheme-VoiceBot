# Fix Voice Assistant — Mischief Fallback + Final Speech Plan

## Steps
- [x] 1. `backend/geminiService.js` — strengthen `extractEntities` prompt to reject off-topic / nonsense transcripts (return all-null JSON).
- [x] 2. `frontend/src/pages/VoiceAssistant.jsx` — skip client-side fallback when Gemini API was used; combine scheme narration + AI explanation in final TTS.
- [x] 3. `frontend/src/utils/eligibilityEngine.js` — update overflow narration to "More schemes are listed on the side, so please look into it."
- [x] 4. Test off-topic speech, valid answers, and final narration.

