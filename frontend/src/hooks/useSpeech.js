import { useCallback, useRef } from "react";

export function useSpeak() {
  const utterRef = useRef(null);

  const stop = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    utterRef.current = null;
  }, []);

  function pickVoice(langCode = "en-IN") {
    const voices = window.speechSynthesis.getVoices();
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith(langCode.toLowerCase())) ||
      voices.find((v) => v.lang.startsWith(langCode.slice(0, 2))) ||
      voices.find((v) => v.lang.startsWith("en-IN")) ||
      voices.find((v) => v.lang.startsWith("en")) ||
      null
    );
  }

  const speakText = useCallback((text, langCode = "en-IN", handlers = {}) => {
    if (typeof window === "undefined" || !window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = langCode;
    u.rate = 0.9;
    u.pitch = 1;
    u.volume = 1;
    const preferred = pickVoice(langCode);
    if (preferred) u.voice = preferred;
    if (typeof handlers?.onEnd === "function") {
      u.onend = handlers.onEnd;
    }
    if (typeof handlers?.onError === "function") {
      u.onerror = handlers.onError;
    }

    utterRef.current = u;
    window.speechSynthesis.speak(u);
  }, []);

  const speakScheme = useCallback((scheme, langCode = "en-IN") => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const parts = [
      scheme.scheme_name,
      scheme.description,
      scheme.benefits,
    ].filter(Boolean);

    const text = parts.join(". ");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = langCode;
    u.rate = 0.92;
    u.pitch = 1;
    u.volume = 1;

    const preferred = pickVoice(langCode);
    if (preferred) u.voice = preferred;

    utterRef.current = u;
    window.speechSynthesis.speak(u);
  }, []);

  return { speakScheme, speakText, stop };
}

/** Load voices (Chrome loads them async) */
export function primeSpeechVoices() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () =>
    window.speechSynthesis.getVoices();
}

export function useVoiceSearch(onText) {
  const recRef = useRef(null);

  const supported =
    typeof window !== "undefined" &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* ignore */
    }
  }, []);

  const start = useCallback((langCode = "en-IN") => {
    if (!supported) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = langCode;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript?.trim();
      if (t) onText(t);
    };
    rec.onerror = () => {};
    recRef.current = rec;
    rec.start();
  }, [supported, onText]);

  return { start, stop, supported };
}
