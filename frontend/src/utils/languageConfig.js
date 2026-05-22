export const LANGUAGES = [
  { code: "en", label: "English", speechCode: "en-IN" },
  { code: "hi", label: "Hindi", speechCode: "hi-IN" },
  { code: "te", label: "Telugu", speechCode: "te-IN" },
  { code: "ta", label: "Tamil", speechCode: "ta-IN" },
];

export const LANGUAGE_LABELS = LANGUAGES.reduce((acc, item) => {
  acc[item.code] = item.label;
  return acc;
}, {});

export const LANGUAGE_SPEECH_CODES = LANGUAGES.reduce((acc, item) => {
  acc[item.code] = item.speechCode;
  return acc;
}, {});

const STATE_LANGUAGE_MAP = {
  telangana: "te",
  "andhra pradesh": "te",
  tamilnadu: "ta",
  "tamil nadu": "ta",
  delhi: "hi",
  "uttar pradesh": "hi",
  bihar: "hi",
  madhya: "hi",
  rajasthan: "hi",
  haryana: "hi",
  uttarakhand: "hi",
  chhattisgarh: "hi",
  jharkhand: "hi",
  himachal: "hi",
};

export function languageFromStateName(stateName) {
  if (!stateName) return "en";
  const value = stateName.toLowerCase();
  for (const key of Object.keys(STATE_LANGUAGE_MAP)) {
    if (value.includes(key)) return STATE_LANGUAGE_MAP[key];
  }
  return "en";
}
