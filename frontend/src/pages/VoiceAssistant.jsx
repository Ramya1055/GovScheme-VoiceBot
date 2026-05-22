import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  extractEntitiesByRules,
  fetchSchemes,
  generateEligibilityExplanation,
} from "../api.js";
import { primeSpeechVoices, useSpeak } from "../hooks/useSpeech.js";
import {
  extractAge,
  extractIncomeAmount,
  extractIncomeCategory,
  extractOccupation,
} from "../utils/entityExtractor.js";
import {
  findEligibleSchemes,
  buildResultNarration,
} from "../utils/eligibilityEngine.js";
import { LANGUAGE_SPEECH_CODES } from "../utils/languageConfig.js";

/** @typedef {'choose_language' | 'ask_age' | 'ask_occupation' | 'ask_income' | 'done'} Stage */

const PROMPTS = {
  en: {
    chooseLanguage: "Please choose your language to start.",
    greetAge:
      "Hello! I am your scheme eligibility assistant. Please tell me your age in years.",
    askOccupation:
      "Thank you. What is your occupation? For example, say student, farmer, worker, or professional.",
    askIncome:
      "What is your yearly income in rupees? For example, say 2 lakhs or 300000.",
    unclearAge:
      "Sorry, I did not catch a clear age. Please say a number between 5 and 100.",
    unclearOccupation:
      "I could not understand your occupation. Try saying student, farmer, worker, unemployed, professional, or business.",
    unclearIncome:
      "Please tell your annual income in rupees. For example, 2 lakhs.",
    noHear: "I did not hear anything. Tap the microphone and try again.",
    explainFail:
      "Could not generate detailed explanation right now. Showing matched schemes.",
  },
  hi: {
    chooseLanguage: "शुरू करने के लिए कृपया अपनी भाषा चुनें।",
    greetAge:
      "नमस्ते! मैं आपकी योजना पात्रता सहायक हूं। कृपया अपनी उम्र बताइए।",
    askOccupation:
      "धन्यवाद। आपका व्यवसाय क्या है? जैसे छात्र, किसान, मजदूर या प्रोफेशनल।",
    askIncome:
      "आपकी सालाना आय कितनी है? उदाहरण: 2 लाख या 300000।",
    unclearAge: "उम्र स्पष्ट नहीं मिली। कृपया 5 से 100 के बीच संख्या बताइए।",
    unclearOccupation:
      "व्यवसाय समझ में नहीं आया। कृपया छात्र, किसान, मजदूर, बेरोजगार, प्रोफेशनल या व्यवसाय कहें।",
    unclearIncome: "कृपया अपनी सालाना आय रुपये में बताइए।",
    noHear: "आवाज साफ नहीं मिली। माइक्रोफोन दबाकर फिर से बोलें।",
    explainFail:
      "अभी विस्तृत व्याख्या नहीं बन पाई। मिलान की गई योजनाएं दिखा रहे हैं।",
  },
  te: {
    chooseLanguage: "ప్రారంభించడానికి దయచేసి మీ భాషను ఎంచుకోండి.",
    greetAge:
      "నమస్కారం! నేను మీ పథకాల అర్హత సహాయకుడిని. దయచేసి మీ వయస్సు చెప్పండి.",
    askOccupation:
      "ధన్యవాదాలు. మీ వృత్తి ఏమిటి? ఉదాహరణకు విద్యార్థి, రైతు, కార్మికుడు, ప్రొఫెషనల్.",
    askIncome:
      "మీ వార్షిక ఆదాయం ఎంత? ఉదాహరణకు 2 లక్షలు లేదా 300000 అని చెప్పండి.",
    unclearAge: "వయస్సు స్పష్టంగా వినిపించలేదు. 5 నుండి 100 మధ్య సంఖ్య చెప్పండి.",
    unclearOccupation:
      "వృత్తి అర్థం కాలేదు. విద్యార్థి, రైతు, కార్మికుడు, నిరుద్యోగి, ప్రొఫెషనల్ లేదా వ్యాపారి అని చెప్పండి.",
    unclearIncome:
      "దయచేసి మీ వార్షిక ఆదాయం రూపాయల్లో చెప్పండి. ఉదాహరణ: 2 లక్షలు.",
    noHear: "ఏమీ వినిపించలేదు. మైక్ నొక్కి మళ్లీ ప్రయత్నించండి.",
    explainFail:
      "ఇప్పుడే వివరమైన వివరణ ఇవ్వలేకపోయాం. సరిపోలిన పథకాలను చూపిస్తున్నాం.",
  },
  ta: {
    chooseLanguage: "தொடங்க உங்கள் மொழியைத் தேர்வு செய்யவும்.",
    greetAge:
      "வணக்கம்! நான் உங்கள் திட்ட தகுதி உதவியாளர். உங்கள் வயதை சொல்லுங்கள்.",
    askOccupation:
      "நன்றி. உங்கள் தொழில் என்ன? உதாரணம்: மாணவர், விவசாயி, தொழிலாளர், நிபுணர்.",
    askIncome:
      "உங்கள் ஆண்டு வருமானம் எவ்வளவு? உதாரணம்: 2 லட்சம் அல்லது 300000.",
    unclearAge:
      "வயது தெளிவாக கிடைக்கவில்லை. 5 முதல் 100 வரை எண்ணை சொல்லுங்கள்.",
    unclearOccupation:
      "தொழில் புரியவில்லை. மாணவர், விவசாயி, தொழிலாளர், வேலைஇல்லா, நிபுணர் அல்லது வியாபாரம் என்று சொல்லுங்கள்.",
    unclearIncome: "வருட வருமானத்தை ரூபாயில் சொல்லுங்கள். உதாரணம்: 2 லட்சம்.",
    noHear: "ஒலி கேட்கவில்லை. மைக் அழுத்தி மீண்டும் முயற்சிக்கவும்.",
    explainFail:
      "இப்போது விரிவான விளக்கத்தை உருவாக்க முடியவில்லை. பொருந்திய திட்டங்களை காட்டுகிறோம்.",
  },
};

function promptFor(languageCode, key) {
  return (PROMPTS[languageCode] || PROMPTS.en)[key] || PROMPTS.en[key];
}

const UI_TEXT = {
  en: {
    backToList: "← Scheme list",
    chooseLanguageTitle: "Choose language / भाषा चुनें / భాషను ఎంచుకోండి / மொழியைத் தேர்ந்தெடுக்கவும்",
    chooseLanguageSub: "Please choose your language to continue.",
    languageLabel: "Language",
    continue: "Continue",
    repeat: "🔁 Repeat",
    restart: "↻ Restart",
    title: "Voice eligibility assistant",
    subtitle: "Answer three questions by voice. We use simple rules on your answers and suggest schemes from the dataset.",
    loadError: "Could not load schemes",
    loadErrorHint: "Start the API server (port 3001).",
    speechUnsupported: "Speech recognition is not supported in this browser. Try Chrome or Edge.",
    stage: "Stage",
    aiExtraction: "AI extraction",
    gemini: "Gemini",
    ruleFallback: "Rule fallback",
    yourAnswers: "Your answers",
    age: "Age",
    occupation: "Occupation",
    income: "Income (INR/year)",
    normalizedOccupation: "Normalized occupation",
    supportedOccupations: "Supported occupations",
    lastTranscript: "Last transcript",
    speakTitle: "Speak your answer",
    listening: "Listening…",
    speak: "🎤 Speak",
    conversationDone: "Conversation complete. Use Restart to begin again.",
    suggestedSchemes: "Suggested schemes",
    resultHint: "Results appear here after you answer all questions.",
    explanation: "Explanation",
    micBlocked: "Microphone access was blocked. Please allow the microphone and try again.",
  },
  hi: {
    backToList: "← योजना सूची",
    chooseLanguageTitle: "भाषा चुनें",
    chooseLanguageSub: "जारी रखने के लिए अपनी भाषा चुनें।",
    languageLabel: "भाषा",
    continue: "जारी रखें",
    repeat: "🔁 दोहराएं",
    restart: "↻ रीस्टार्ट",
    title: "वॉइस पात्रता सहायक",
    subtitle: "आवाज़ से तीन सवालों के जवाब दें। आपके जवाबों के आधार पर योजनाएं सुझाई जाएंगी।",
    loadError: "योजनाएं लोड नहीं हो सकीं",
    loadErrorHint: "API सर्वर शुरू करें (पोर्ट 3001)।",
    speechUnsupported: "इस ब्राउज़र में स्पीच रिकॉग्निशन समर्थित नहीं है। Chrome या Edge आज़माएं।",
    stage: "चरण",
    aiExtraction: "AI निष्कर्षण",
    gemini: "Gemini",
    ruleFallback: "रूल फॉलबैक",
    yourAnswers: "आपके उत्तर",
    age: "उम्र",
    occupation: "व्यवसाय",
    income: "आय (रु/वर्ष)",
    normalizedOccupation: "सामान्यीकृत व्यवसाय",
    supportedOccupations: "समर्थित व्यवसाय",
    lastTranscript: "अंतिम ट्रांसक्रिप्ट",
    speakTitle: "अपना जवाब बोलें",
    listening: "सुन रहा है…",
    speak: "🎤 बोलें",
    conversationDone: "बातचीत पूरी हुई। फिर से शुरू करने के लिए रीस्टार्ट करें।",
    suggestedSchemes: "सुझाई गई योजनाएं",
    resultHint: "सभी सवालों के बाद परिणाम यहां दिखेंगे।",
    explanation: "व्याख्या",
    micBlocked: "माइक्रोफोन अनुमति बंद है। कृपया अनुमति दें और फिर कोशिश करें।",
  },
  te: {
    backToList: "← పథకాల జాబితా",
    chooseLanguageTitle: "భాషను ఎంచుకోండి",
    chooseLanguageSub: "కొనసాగించడానికి మీ భాషను ఎంచుకోండి.",
    languageLabel: "భాష",
    continue: "కొనసాగించండి",
    repeat: "🔁 మళ్లీ వినండి",
    restart: "↻ మళ్లీ ప్రారంభించండి",
    title: "వాయిస్ అర్హత సహాయకుడు",
    subtitle: "వాయిస్ ద్వారా మూడు ప్రశ్నలకు సమాధానం ఇవ్వండి. మీ సమాధానాల ఆధారంగా పథకాలు సూచిస్తాం.",
    loadError: "పథకాలను లోడ్ చేయలేకపోయాం",
    loadErrorHint: "API సర్వర్ ప్రారంభించండి (పోర్ట్ 3001).",
    speechUnsupported: "ఈ బ్రౌజర్‌లో స్పీచ్ రికగ్నిషన్ అందుబాటులో లేదు. Chrome లేదా Edge వాడండి.",
    stage: "దశ",
    aiExtraction: "AI ఎక్స్‌ట్రాక్షన్",
    gemini: "Gemini",
    ruleFallback: "రూల్ ఫాల్బ్యాక్",
    yourAnswers: "మీ సమాధానాలు",
    age: "వయస్సు",
    occupation: "వృత్తి",
    income: "ఆదాయం (రూ/సంవత్సరం)",
    normalizedOccupation: "సాధారణీకరించిన వృత్తి",
    supportedOccupations: "మద్దతున్న వృత్తులు",
    lastTranscript: "చివరి ట్రాన్స్‌క్రిప్ట్",
    speakTitle: "మీ జవాబు మాట్లాడండి",
    listening: "వింటోంది…",
    speak: "🎤 మాట్లాడు",
    conversationDone: "సంభాషణ పూర్తైంది. మళ్లీ మొదలుపెట్టడానికి రీస్టార్ట్ నొక్కండి.",
    suggestedSchemes: "సూచించిన పథకాలు",
    resultHint: "మీరు అన్ని ప్రశ్నలకు సమాధానం ఇచ్చిన తర్వాత ఫలితాలు ఇక్కడ కనిపిస్తాయి.",
    explanation: "వివరణ",
    micBlocked: "మైక్ అనుమతి నిలిపివేయబడింది. దయచేసి అనుమతించి మళ్లీ ప్రయత్నించండి.",
  },
  ta: {
    backToList: "← திட்டப் பட்டியல்",
    chooseLanguageTitle: "மொழியை தேர்ந்தெடுக்கவும்",
    chooseLanguageSub: "தொடர உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்.",
    languageLabel: "மொழி",
    continue: "தொடரவும்",
    repeat: "🔁 மீண்டும் கேள்",
    restart: "↻ மீண்டும் தொடங்கு",
    title: "குரல் தகுதி உதவியாளர்",
    subtitle: "குரல் மூலம் மூன்று கேள்விகளுக்கு பதிலளிக்கவும். உங்கள் பதில்களின் அடிப்படையில் திட்டங்கள் பரிந்துரைக்கப்படும்.",
    loadError: "திட்டங்களை ஏற்ற முடியவில்லை",
    loadErrorHint: "API சேவையை தொடங்குங்கள் (port 3001).",
    speechUnsupported: "இந்த உலாவியில் குரல் அங்கீகாரம் இல்லை. Chrome அல்லது Edge முயற்சிக்கவும்.",
    stage: "நிலை",
    aiExtraction: "AI எடுப்பு",
    gemini: "Gemini",
    ruleFallback: "Rule fallback",
    yourAnswers: "உங்கள் பதில்கள்",
    age: "வயது",
    occupation: "தொழில்",
    income: "வருமானம் (ரூ/ஆண்டு)",
    normalizedOccupation: "சீர்படுத்திய தொழில்",
    supportedOccupations: "ஆதரவு தொழில்கள்",
    lastTranscript: "கடைசி உரை",
    speakTitle: "உங்கள் பதிலை பேசுங்கள்",
    listening: "கேட்கிறது…",
    speak: "🎤 பேசு",
    conversationDone: "உரையாடல் முடிந்தது. மீண்டும் தொடங்க Restart அழுத்தவும்.",
    suggestedSchemes: "பரிந்துரைக்கப்பட்ட திட்டங்கள்",
    resultHint: "அனைத்து கேள்விகளுக்கும் பதில் அளித்த பின் முடிவுகள் இங்கு தோன்றும்.",
    explanation: "விளக்கம்",
    micBlocked: "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. அனுமதி அளித்து மீண்டும் முயற்சிக்கவும்.",
  },
};

function uiFor(languageCode, key) {
  return (UI_TEXT[languageCode] || UI_TEXT.en)[key] || UI_TEXT.en[key];
}

function nextStageFor(profile) {
  if (profile.age == null) return "ask_age";
  if (profile.occupation == null) return "ask_occupation";
  if (profile.income == null) return "ask_income";
  return "done";
}

// Keep in sync with existing rule-based extractor + eligibility logic.
const SUPPORTED_OCCUPATIONS = [
  "student",
  "farmer",
  "worker",
  "unemployed",
  "professional",
  "business",
];
const LANGUAGE_LABELS = {
  en: "English",
  hi: "Hindi",
  te: "Telugu",
  ta: "Tamil",
};

function fallbackExtraction(text) {
  const incomeCategory = extractIncomeCategory(text);
  const categoryToAmount = {
    low: 200000,
    middle: 600000,
    high: 1200000,
  };
  return {
    age: extractAge(text),
    occupation: extractOccupation(text),
    income: extractIncomeAmount(text) ?? categoryToAmount[incomeCategory] ?? null,
  };
}

async function translateViaGoogle(text, languageCode) {
  if (!text || !languageCode || languageCode === "en") return text;
  const target = String(languageCode).split("-")[0];
  const url =
    "https://translate.googleapis.com/translate_a/single" +
    `?client=gtx&sl=auto&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("Google translate failed");
  const data = await resp.json();
  const translated = Array.isArray(data?.[0])
    ? data[0].map((part) => (Array.isArray(part) ? part[0] : "")).join("")
    : "";
  return translated || text;
}

export default function VoiceAssistant() {
  const [messages, setMessages] = useState([]);
  const [stage, setStage] = useState(/** @type {Stage} */ ("choose_language"));
  const [profile, setProfile] = useState({
    age: null,
    occupation: null,
    income: null,
  });
  const [results, setResults] = useState(/** @type {any[]} */ ([]));
  const [displayResults, setDisplayResults] = useState(/** @type {any[]} */ ([]));
  const [schemes, setSchemes] = useState([]);
  const [loadError, setLoadError] = useState(null);
  const [listening, setListening] = useState(false);
  const [speechOk, setSpeechOk] = useState(true);
  const [selectedLanguage, setSelectedLanguage] = useState(() => {
    if (typeof window === "undefined") return "en";
    return window.localStorage.getItem("app_language") || "en";
  });
  const [languageConfirmed, setLanguageConfirmed] = useState(false);
  const [lastTranscript, setLastTranscript] = useState("");
  const [explanation, setExplanation] = useState("");
  const [aiExtractionMode, setAiExtractionMode] = useState("");

  const schemesRef = useRef([]);
  const stageRef = useRef(stage);
  const profileRef = useRef(profile);
  const languageRef = useRef(selectedLanguage);
  const lastSpokenRef = useRef("");
  const [lastSpoken, setLastSpoken] = useState("");
  const initializedRef = useRef(false);
  const startListeningRef = useRef(() => {});
  const explanationFetchedRef = useRef(false);

  const { speakText, stop } = useSpeak();

  useEffect(() => {
    schemesRef.current = schemes;
  }, [schemes]);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  useEffect(() => {
    languageRef.current = selectedLanguage;
    if (typeof window !== "undefined") {
      window.localStorage.setItem("app_language", selectedLanguage);
    }
  }, [selectedLanguage]);

  useEffect(() => {
    setSpeechOk(
      typeof window !== "undefined" &&
        !!(window.SpeechRecognition || window.webkitSpeechRecognition)
    );
  }, []);

  useEffect(() => {
    primeSpeechVoices();
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchSchemes();
        if (!cancelled) {
          setSchemes(data);
          schemesRef.current = data;
        }
      } catch (e) {
        if (!cancelled) setLoadError(e.message);
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [stop]);

  const pushAssistant = useCallback(
    (text, speakAloud = true, autoListenAfterSpeak = false) => {
      setMessages((m) => [...m, { role: "assistant", text }]);
      lastSpokenRef.current = text;
      setLastSpoken(text);
      if (speakAloud) {
        speakText(text, LANGUAGE_SPEECH_CODES[languageRef.current] || "en-IN", {
          onEnd: () => {
            if (
              autoListenAfterSpeak &&
              stageRef.current !== "done" &&
              stageRef.current !== "choose_language"
            ) {
              startListeningRef.current();
            }
          },
        });
      }
    },
    [speakText]
  );

  const pushUser = useCallback((text) => {
    setMessages((m) => [...m, { role: "user", text }]);
  }, []);

  const beginConversation = useCallback(() => {
    stop();
    setProfile({ age: null, occupation: null, income: null });
    setResults([]);
    setDisplayResults([]);
    setExplanation("");
    setAiExtractionMode("");
    setStage("choose_language");
    explanationFetchedRef.current = false;
    setLanguageConfirmed(false);
    setMessages([]);
    setLastSpoken("");
    queueMicrotask(() => {
      pushAssistant(promptFor(languageRef.current, "chooseLanguage"), true);
    });
  }, [pushAssistant, stop]);

  const beginQuestions = useCallback(() => {
    if (stageRef.current !== "choose_language") return;
    setLanguageConfirmed(true);
    setStage("ask_age");
    queueMicrotask(() => {
      pushAssistant(promptFor(languageRef.current, "greetAge"), true, true);
    });
  }, [pushAssistant]);

  useEffect(() => {
    if (loadError || schemes.length === 0 || initializedRef.current) return;
    initializedRef.current = true;
    beginConversation();
  }, [loadError, schemes.length, beginConversation]);

  const processTranscript = useCallback(
    async (raw) => {
      const text = (raw || "").trim();
      if (!text) {
        pushAssistant(promptFor(languageRef.current, "noHear"), true);
        return;
      }
      if (stageRef.current === "choose_language") return;

      setLastTranscript(text);
      pushUser(text);
      let extracted = null;
      try {
        const data = await extractEntitiesByRules({
          text,
          language: languageRef.current,
        });
        extracted = data?.extracted || null;
      } catch {
        extracted = null;
      }

      const fallback = fallbackExtraction(text);
      const merged = {
        ...profileRef.current,
        age: extracted?.age ?? profileRef.current.age ?? fallback?.age ?? null,
        occupation:
          extracted?.occupation ??
          profileRef.current.occupation ??
          fallback?.occupation ??
          null,
        income: extracted?.income ?? profileRef.current.income ?? fallback?.income ?? null,
      };

      setProfile(merged);
      profileRef.current = merged;
      setAiExtractionMode("fallback");

      const nextStage = nextStageFor(merged);
      setStage(nextStage);

      if (nextStage === "ask_age") {
        pushAssistant(promptFor(languageRef.current, "unclearAge"), true, true);
        return;
      }
      if (nextStage === "ask_occupation") {
        pushAssistant(promptFor(languageRef.current, "askOccupation"), true, true);
        return;
      }
      if (nextStage === "ask_income") {
        pushAssistant(promptFor(languageRef.current, "askIncome"), true, true);
        return;
      }

      const matched = findEligibleSchemes(merged, schemesRef.current);
      setResults(matched);
      if (languageRef.current !== "en" && matched.length > 0) {
        try {
          const translatedNames = await Promise.all(
            matched.map(({ scheme }) =>
              translateViaGoogle(scheme?.scheme_name || "", languageRef.current)
            )
          );
          setDisplayResults(
            matched.map((item, idx) => ({
              ...item,
              scheme: { ...item.scheme, scheme_name: translatedNames[idx] || item.scheme.scheme_name },
            }))
          );
        } catch {
          setDisplayResults(matched);
        }
      } else {
        setDisplayResults(matched);
      }

      let explainText = explanation;
      if (!explanationFetchedRef.current) {
        explanationFetchedRef.current = true;
        try {
          const explain = await generateEligibilityExplanation({
            language: languageRef.current,
            userData: merged,
            schemes: matched,
          });
          explainText = explain?.explanation || "";
        } catch {
          explainText = promptFor(languageRef.current, "explainFail");
        }
      }
      setExplanation(explainText);

      const { lines, full } = buildResultNarration(matched, languageRef.current);
      const extra = explainText ? [explainText] : [];
      setMessages((m) => [
        ...m,
        ...lines.map((line) => ({ role: "assistant", text: line })),
        ...extra.map((line) => ({ role: "assistant", text: line })),
      ]);
      const finalSpeech = explainText ? `${full} ${explainText}` : full;
      lastSpokenRef.current = finalSpeech;
      setLastSpoken(finalSpeech);
      speakText(finalSpeech, LANGUAGE_SPEECH_CODES[languageRef.current] || "en-IN");
    },
    [pushAssistant, pushUser, speakText, explanation]
  );

  const startListening = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setSpeechOk(false);
      return;
    }
    if (stageRef.current === "done" || stageRef.current === "choose_language" || listening) return;

    stop();
    const rec = new SR();
    rec.lang = LANGUAGE_SPEECH_CODES[languageRef.current] || "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === "no-speech" || ev.error === "audio-capture") {
        pushAssistant(promptFor(languageRef.current, "noHear"), true);
      } else if (ev.error === "not-allowed") {
        pushAssistant(
          uiFor(languageRef.current, "micBlocked"),
          true
        );
      }
    };
    rec.onresult = (e) => {
      if (!e.results?.length) return;
      const last = e.results[e.results.length - 1];
      if (!last?.isFinal) return;
      rec.stop();
      const t = last[0]?.transcript?.trim();
      if (t) void processTranscript(t);
    };

    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }, [processTranscript, pushAssistant, stop]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const repeatLast = useCallback(() => {
    if (lastSpokenRef.current) {
      speakText(lastSpokenRef.current, LANGUAGE_SPEECH_CODES[languageRef.current] || "en-IN");
    }
  }, [speakText]);

  if (!languageConfirmed) {
    return (
      <div className="page voice-assistant">
        <div className="va-toolbar">
          <Link to="/" className="va-back">
            {uiFor(selectedLanguage, "backToList")}
          </Link>
        </div>

        <section className="va-hero">
          <h1 className="va-title">{uiFor(selectedLanguage, "chooseLanguageTitle")}</h1>
          <p className="va-sub">
            {uiFor(selectedLanguage, "chooseLanguageSub")}
          </p>
        </section>

        <div className="va-chat card-panel" style={{ maxWidth: "620px", margin: "0 auto" }}>
          <div className="va-profile card-panel card-panel--inline">
            <h3 className="va-profile-title">{uiFor(selectedLanguage, "languageLabel")}</h3>
            <select
              className="input"
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              aria-label="Preferred language"
              style={{ minWidth: "260px" }}
            >
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
              <option value="te">తెలుగు (Telugu)</option>
              <option value="ta">தமிழ் (Tamil)</option>
            </select>
            <p className="muted small" style={{ marginTop: "0.6rem" }}>
              {promptFor(selectedLanguage, "chooseLanguage")}
            </p>
          </div>

          <div className="va-mic-row">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={beginQuestions}
              disabled={!!loadError || !schemes.length}
            >
              {uiFor(selectedLanguage, "continue")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page voice-assistant">
      <div className="va-toolbar">
        <Link to="/" className="va-back">
          {uiFor(selectedLanguage, "backToList")}
        </Link>
        <div className="va-toolbar-actions">
          <select
            className="input btn--sm"
            value={selectedLanguage}
            onChange={(e) => {
              setSelectedLanguage(e.target.value);
              if (stageRef.current === "choose_language") {
                setMessages((m) => [...m, { role: "assistant", text: promptFor(e.target.value, "chooseLanguage") }]);
              }
            }}
            aria-label="Preferred language"
          >
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="te">Telugu</option>
            <option value="ta">Tamil</option>
          </select>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={repeatLast}
            disabled={!lastSpoken}
          >
            {uiFor(selectedLanguage, "repeat")}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={beginConversation}
          >
            {uiFor(selectedLanguage, "restart")}
          </button>
        </div>
      </div>

      <section className="va-hero">
        <h1 className="va-title">{uiFor(selectedLanguage, "title")}</h1>
        <p className="va-sub">
          {uiFor(selectedLanguage, "subtitle")}
        </p>
      </section>

      {loadError && (
        <p className="error">
          {uiFor(selectedLanguage, "loadError")}: {loadError}. {uiFor(selectedLanguage, "loadErrorHint")}
        </p>
      )}

      {!speechOk && (
        <p className="error">
          {uiFor(selectedLanguage, "speechUnsupported")}
        </p>
      )}

      <div className="va-layout">
        <div className="va-chat card-panel">
          <div className="va-chat-header">
            <span className="va-stage-badge">
              {uiFor(selectedLanguage, "stage")}: <strong>{stage}</strong>
            </span>
            {aiExtractionMode && (
              <span className="va-stage-badge" style={{ marginLeft: "0.8rem" }}>
                {uiFor(selectedLanguage, "aiExtraction")}: <strong>{aiExtractionMode === "gemini" ? uiFor(selectedLanguage, "gemini") : uiFor(selectedLanguage, "ruleFallback")}</strong>
              </span>
            )}
          </div>
          <div className="va-messages" aria-live="polite">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`va-bubble va-bubble--${msg.role}`}
              >
                {msg.text}
              </div>
            ))}
          </div>

          <div className="va-profile card-panel card-panel--inline">
            <h3 className="va-profile-title">{uiFor(selectedLanguage, "yourAnswers")}</h3>
            <ul className="va-profile-list">
              <li>{uiFor(selectedLanguage, "age")}: {profile.age ?? "—"}</li>
              <li>{uiFor(selectedLanguage, "occupation")}: {profile.occupation ?? "—"}</li>
              <li>{uiFor(selectedLanguage, "income")}: {profile.income ?? "—"}</li>
              <li>{uiFor(selectedLanguage, "languageLabel")}: {LANGUAGE_LABELS[selectedLanguage] || selectedLanguage}</li>
              <li>{uiFor(selectedLanguage, "normalizedOccupation")}: {profile.occupation ?? "—"}</li>
            </ul>
            <p className="muted small">
              {uiFor(selectedLanguage, "supportedOccupations")}: {SUPPORTED_OCCUPATIONS.join(", ")}
            </p>
          </div>
          {lastTranscript && (
            <p className="muted small">{uiFor(selectedLanguage, "lastTranscript")}: {lastTranscript}</p>
          )}

          <div className="va-mic-row">
            <button
              type="button"
              className={`btn btn--mic-large ${listening ? "is-listening" : ""}`}
              onClick={startListening}
              disabled={!!loadError || !schemes.length || stage === "done"}
              title={uiFor(selectedLanguage, "speakTitle")}
            >
              {listening ? uiFor(selectedLanguage, "listening") : uiFor(selectedLanguage, "speak")}
            </button>
            {stage === "done" && (
              <p className="va-hint muted">
                {uiFor(selectedLanguage, "conversationDone")}
              </p>
            )}
          </div>
        </div>

        <aside className="va-side card-panel">
          <h3 className="va-side-title">{uiFor(selectedLanguage, "suggestedSchemes")}</h3>
          {results.length === 0 && stage !== "done" && (
            <p className="muted small">
              {uiFor(selectedLanguage, "resultHint")}
            </p>
          )}
          {displayResults.length > 0 && (
            <ol className="va-scheme-list">
              {displayResults.map(({ scheme, reasons }) => (
                <li key={scheme.id}>
                  <Link to={`/scheme/${encodeURIComponent(scheme.id)}`}>
                    {scheme.scheme_name}
                  </Link>
                  <span className="va-reason">
                    {reasons.join(" · ")}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {explanation && (
            <>
              <h3 className="va-side-title">{uiFor(selectedLanguage, "explanation")}</h3>
              <p className="muted small">{explanation}</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
