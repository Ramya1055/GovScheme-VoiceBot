import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchScheme } from "../api.js";
import { primeSpeechVoices, useSpeak } from "../hooks/useSpeech.js";
import { LANGUAGE_SPEECH_CODES } from "../utils/languageConfig.js";

const DETAIL_TEXT = {
  en: {
    back: "← All schemes",
    speakSummary: "🔊 Speak summary",
    stop: "Stop",
    description: "Description",
    aiSummary: "✨ AI Summary",
    generating: "Generating AI summary…",
    unavailable: "AI summary unavailable.",
    noSummary: "No AI summary available.",
    benefits: "Benefits",
    eligibility: "Eligibility",
    applicationProcess: "Application process",
    documents: "Documents",
    tags: "Tags",
    loading: "Loading…",
    backShort: "← Back",
    notFound: "Not found",
    backToList: "← Back to list",
    language: "Language",
    translationUnavailable:
      "Selected language content is temporarily unavailable. Showing original text.",
  },
  hi: {
    back: "← सभी योजनाएं",
    speakSummary: "🔊 सारांश सुनें",
    stop: "रोकें",
    description: "विवरण",
    benefits: "लाभ",
    eligibility: "पात्रता",
    applicationProcess: "आवेदन प्रक्रिया",
    documents: "दस्तावेज़",
    tags: "टैग",
    loading: "लोड हो रहा है…",
    backShort: "← वापस",
    notFound: "नहीं मिला",
    backToList: "← सूची पर वापस",
    language: "भाषा",
    translationUnavailable:
      "चुनी हुई भाषा की सामग्री अभी उपलब्ध नहीं है। मूल पाठ दिखाया जा रहा है।",
  },
  te: {
    back: "← అన్ని పథకాలు",
    speakSummary: "🔊 సారాంశం వినండి",
    stop: "ఆపు",
    description: "వివరణ",
    benefits: "ప్రయోజనాలు",
    eligibility: "అర్హత",
    applicationProcess: "దరఖాస్తు విధానం",
    documents: "పత్రాలు",
    tags: "ట్యాగులు",
    loading: "లోడ్ అవుతోంది…",
    backShort: "← వెనుకకు",
    notFound: "కనబడలేదు",
    backToList: "← జాబితాకు వెనుకకు",
    language: "భాష",
    translationUnavailable:
      "ఎంచుకున్న భాషలో కంటెంట్ ప్రస్తుతం అందుబాటులో లేదు. అసలు పాఠ్యాన్ని చూపిస్తున్నాం.",
  },
  ta: {
    back: "← அனைத்து திட்டங்கள்",
    speakSummary: "🔊 சுருக்கம் கேள்",
    stop: "நிறுத்து",
    description: "விளக்கம்",
    benefits: "நன்மைகள்",
    eligibility: "தகுதி",
    applicationProcess: "விண்ணப்ப செயல்முறை",
    documents: "ஆவணங்கள்",
    tags: "குறிச்சொற்கள்",
    loading: "ஏற்றப்படுகிறது…",
    backShort: "← பின்",
    notFound: "கிடைக்கவில்லை",
    backToList: "← பட்டியலுக்கு பின்",
    language: "மொழி",
    translationUnavailable:
      "தேர்ந்தெடுத்த மொழி உள்ளடக்கம் தற்காலிகமாக கிடைக்கவில்லை. அசல் உரை காட்டப்படுகிறது.",
  },
};

function detailText(languageCode, key) {
  return (DETAIL_TEXT[languageCode] || DETAIL_TEXT.en)[key] || DETAIL_TEXT.en[key];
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

async function translateListViaGoogle(items, languageCode) {
  if (!Array.isArray(items) || !items.length || languageCode === "en") return items || [];
  return Promise.all(items.map((item) => translateViaGoogle(String(item || ""), languageCode)));
}

function List({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="detail-block">
      <h3>{title}</h3>
      <ul className="detail-list">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </section>
  );
}

export default function SchemeDetail() {
  const { id } = useParams();
  const [selectedLanguage, setSelectedLanguage] = useState(() => {
    if (typeof window === "undefined") return "en";
    return window.localStorage.getItem("app_language") || "en";
  });
  const [scheme, setScheme] = useState(null);
  const [displayScheme, setDisplayScheme] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [translationError, setTranslationError] = useState(false);
  const { speakText, stop } = useSpeak();

  useEffect(() => {
    primeSpeechVoices();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const syncLanguage = () => {
      setSelectedLanguage(window.localStorage.getItem("app_language") || "en");
    };
    const onFocus = () => syncLanguage();
    const onStorage = (e) => {
      if (!e.key || e.key === "app_language") syncLanguage();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      setTranslationError(false);
      setDisplayScheme(null);
      try {
        const data = await fetchScheme(id);
        if (!cancelled) setScheme(data);
        let localized = data;
        if (data && selectedLanguage !== "en") {
          try {
            const [
              schemeName,
              description,
              benefits,
              category,
              level,
              eligibility,
              applicationProcess,
              documents,
              tags,
            ] = await Promise.all([
              translateViaGoogle(data.scheme_name || "", selectedLanguage),
              translateViaGoogle(data.description || "", selectedLanguage),
              translateViaGoogle(data.benefits || "", selectedLanguage),
              translateViaGoogle(data.category || "", selectedLanguage),
              translateViaGoogle(data.level || "", selectedLanguage),
              translateListViaGoogle(data.eligibility || [], selectedLanguage),
              translateListViaGoogle(data.application_process || [], selectedLanguage),
              translateListViaGoogle(data.documents || [], selectedLanguage),
              translateListViaGoogle(data.tags || [], selectedLanguage),
            ]);
            if (!cancelled) {
              localized = {
                ...data,
                scheme_name: schemeName,
                description,
                benefits,
                category,
                level,
                eligibility,
                application_process: applicationProcess,
                documents,
                tags,
              };
            }
          } catch {
            localized = data;
            if (!cancelled) setTranslationError(true);
          }
        }
        if (!cancelled) setDisplayScheme(localized);
      } catch (e) {
        if (!cancelled) setErr(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [id, selectedLanguage, stop]);

  if (loading) {
    return (
      <p className="muted">
        <Link to="/">{detailText(selectedLanguage, "backShort")}</Link> {detailText(selectedLanguage, "loading")}
      </p>
    );
  }
  const activeScheme = displayScheme || scheme;

  if (err || !activeScheme) {
    return (
      <div className="page">
        <p className="error">{err || detailText(selectedLanguage, "notFound")}</p>
        <Link to="/">{detailText(selectedLanguage, "backToList")}</Link>
      </div>
    );
  }

  return (
    <div className="page detail">
      <Link className="back-link" to="/">
        {detailText(selectedLanguage, "back")}
      </Link>

      <header className="detail-header">
        <div className="detail-badges">
          <span className="badge badge--level">{activeScheme.level}</span>
          <span className="badge badge--cat">{activeScheme.category}</span>
        </div>
        <h1 className="detail-title">{activeScheme.scheme_name}</h1>
        <p className="muted small">
          {detailText(selectedLanguage, "language")}: {selectedLanguage}
        </p>
        {translationError && selectedLanguage !== "en" && (
          <p className="muted small">{detailText(selectedLanguage, "translationUnavailable")}</p>
        )}
        <div className="detail-actions">
          <button
            type="button"
            className="btn btn--speak"
            onClick={async () => {
              const baseSpeechText =
                [activeScheme.scheme_name, activeScheme.description, activeScheme.benefits]
                  .filter(Boolean)
                  .join(". ");
              let speechText = baseSpeechText;
              if (selectedLanguage !== "en") {
                try {
                  speechText = await translateViaGoogle(baseSpeechText, selectedLanguage);
                } catch {
                  speechText = baseSpeechText;
                }
              }
              speakText(speechText, LANGUAGE_SPEECH_CODES[selectedLanguage] || "en-IN");
            }}
          >
            {detailText(selectedLanguage, "speakSummary")}
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => stop()}>
            {detailText(selectedLanguage, "stop")}
          </button>
        </div>
      </header>

      <section className="detail-block">
        <h3>{detailText(selectedLanguage, "description")}</h3>
        <p className="prose">{activeScheme.description}</p>
      </section>

      <section className="detail-block">
        <h3>{detailText(selectedLanguage, "benefits")}</h3>
        <p className="prose">{activeScheme.benefits}</p>
      </section>

      <List title={detailText(selectedLanguage, "eligibility")} items={activeScheme.eligibility} />
      <List title={detailText(selectedLanguage, "applicationProcess")} items={activeScheme.application_process} />
      <List title={detailText(selectedLanguage, "documents")} items={activeScheme.documents} />

      {activeScheme.tags?.length > 0 && (
        <section className="detail-block">
          <h3>{detailText(selectedLanguage, "tags")}</h3>
          <div className="tag-row">
            {activeScheme.tags.map((t) => (
              <span key={t} className="tag-pill">
                {t}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
