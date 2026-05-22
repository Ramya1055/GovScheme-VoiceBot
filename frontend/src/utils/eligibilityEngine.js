/**
 * Rule-based eligibility: map user profile → schemes from dataset.
 */

function blob(scheme) {
  return [
    scheme.scheme_name,
    scheme.description,
    scheme.category,
    ...(scheme.tags || []),
    ...(scheme.eligibility || []).join(" "),
  ]
    .join(" ")
    .toLowerCase();
}

function parseIncomeCeiling(text) {
  const t = String(text || "")
    .toLowerCase()
    .replace(/,/g, "");
  if (!t) return null;

  const toNumber = (raw, unit) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    if (unit === "crore" || unit === "cr") return Math.round(n * 10000000);
    if (unit === "lakh" || unit === "lakhs" || unit === "lac" || unit === "lacs") {
      return Math.round(n * 100000);
    }
    if (unit === "thousand" || unit === "k") return Math.round(n * 1000);
    return Math.round(n);
  };

  const cappedPatterns = [
    /(?:income|annual income)[^\d]{0,20}(?:less than|below|under|up to|upto|not exceed(?:ing)?|maximum)\s*(\d+(?:\.\d+)?)\s*(crore|cr|lakh|lakhs|lac|lacs|thousand|k)?/,
    /(?:less than|below|under|up to|upto|not exceed(?:ing)?|maximum)\s*(\d+(?:\.\d+)?)\s*(crore|cr|lakh|lakhs|lac|lacs|thousand|k)?/,
    /(?:income)[^\d]{0,20}(?:<=|<)\s*(\d+(?:\.\d+)?)\s*(crore|cr|lakh|lakhs|lac|lacs|thousand|k)?/,
  ];

  for (const re of cappedPatterns) {
    const m = t.match(re);
    if (!m) continue;
    const value = toNumber(m[1], m[2]);
    if (value != null) return value;
  }

  return null;
}

function isIncomeCompatible(scheme, income) {
  if (typeof income !== "number" || !Number.isFinite(income)) return true;
  const texts = [scheme?.description, ...(scheme?.eligibility || [])];
  const limits = texts.map(parseIncomeCeiling).filter((n) => typeof n === "number");
  if (!limits.length) return true;
  const strictestCap = Math.min(...limits);
  return income <= strictestCap;
}

/**
 * @param {{ age: number|null, occupation: string|null, income: string|number|null }} profile
 * @param {object[]} schemes
 * @returns {{ scheme: object, reasons: string[] }[]}
 */
export function findEligibleSchemes(profile, schemes) {
  const { age, occupation, income } = profile;
  const incomeBand =
    typeof income === "number"
      ? income <= 300000
        ? "low"
        : income <= 1000000
          ? "middle"
          : "high"
      : income;
  const matches = new Map();

  function add(scheme, reason) {
    if (!scheme?.id) return;
    const cur = matches.get(scheme.id);
    if (!cur) {
      matches.set(scheme.id, { scheme, reasons: [reason] });
    } else if (!cur.reasons.includes(reason)) {
      cur.reasons.push(reason);
    }
  }

  for (const s of schemes) {
    const b = blob(s);
    const incomeOk = isIncomeCompatible(s, income);
    if (!incomeOk) continue;

    if (age != null && age < 18 && occupation === "student") {
      if (
        /pre-matric|scholar|student|matric|school/i.test(s.scheme_name) ||
        (s.tags || []).some((t) => /student|scholar|education/i.test(t)) ||
        /student.*class|class.*6|class.*10/i.test(b)
      ) {
        add(s, "young student");
      }
    }

    if (occupation === "farmer") {
      if (
        /farmer|paddy|agriculture|grower|crop/i.test(b) ||
        (s.tags || []).some((t) => /farmer|agriculture/i.test(t))
      ) {
        add(s, "farmer");
      }
    }

    if (age != null && age >= 60) {
      if (/pension|old age|senior|elder/i.test(b)) {
        add(s, "senior citizen");
      }
    }

    if (incomeBand === "low") {
      if (
        /welfare|financial assistance|bpl|relief|subsidy for poor/i.test(b) ||
        (s.category || "").toLowerCase().includes("welfare")
      ) {
        add(s, "low income / welfare");
      }
    }

    if (occupation === "worker") {
      if (/worker|construction|bocw|labor|labour|shramik/i.test(b)) {
        add(s, "worker");
      }
    }

    if (occupation === "unemployed" && incomeBand === "low") {
      if (/employment|skill|training|livelihood/i.test(b)) {
        add(s, "unemployed support");
      }
    }
  }

  let list = [...matches.values()].sort((a, b) => {
    if (b.reasons.length !== a.reasons.length) return b.reasons.length - a.reasons.length;
    return a.scheme.scheme_name.localeCompare(b.scheme.scheme_name);
  });

  if (list.length === 0) {
    const incomeCompatibleSchemes = schemes.filter((s) => isIncomeCompatible(s, income));
    const fallback = incomeCompatibleSchemes.length ? incomeCompatibleSchemes : schemes;
    list = fallback.slice(0, 4).map((scheme) => ({
      scheme,
      reasons: ["general match — verify on official site"],
    }));
  }

  return list.slice(0, 8);
}

/**
 * Short sentences for display and TTS.
 * @param {{ scheme: object }[]} results
 */
export function buildResultNarration(results, languageCode = "en") {
  const NARRATION = {
    en: {
      none: "We could not suggest schemes from your answers. Try browsing all schemes on the home page.",
      count: (n) => `You may be eligible for ${n} scheme${n === 1 ? "" : "s"}.`,
      ord: ["First", "Second", "Third", "Fourth", "Fifth"],
      schemeLine: (ord, name) => `${ord} scheme is ${name}.`,
      more: "More schemes are listed on the side, so please look into it.",
    },
    hi: {
      none: "आपके जवाबों से योजना सुझाव नहीं मिल सके। कृपया होम पेज पर सभी योजनाएं देखें।",
      count: (n) => `आप ${n} योजना${n === 1 ? "" : "ओं"} के लिए पात्र हो सकते हैं।`,
      ord: ["पहली", "दूसरी", "तीसरी", "चौथी", "पांचवीं"],
      schemeLine: (ord, name) => `${ord} योजना है ${name}।`,
      more: "और योजनाएं दाईं ओर सूची में हैं, कृपया उन्हें भी देखें।",
    },
    te: {
      none: "మీ జవాబుల ఆధారంగా పథకాలను సూచించలేకపోయాము. హోమ్ పేజీలో అన్ని పథకాలను చూడండి.",
      count: (n) => `మీకు ${n} పథకం${n === 1 ? "" : "లు"} అర్హత ఉండవచ్చు.`,
      ord: ["మొదటి", "రెండవ", "మూడవ", "నాలుగవ", "ఐదవ"],
      schemeLine: (ord, name) => `${ord} పథకం ${name}.`,
      more: "మరిన్ని పథకాలు పక్కనున్న జాబితాలో ఉన్నాయి, దయచేసి చూడండి.",
    },
    ta: {
      none: "உங்கள் பதில்களின் அடிப்படையில் திட்டங்களை பரிந்துரைக்க முடியவில்லை. முகப்புப் பக்கத்தில் அனைத்து திட்டங்களையும் பாருங்கள்.",
      count: (n) => `உங்களுக்கு ${n} திட்ட${n === 1 ? "ம்" : "ங்கள்"} தகுதி இருக்கலாம்.`,
      ord: ["முதல்", "இரண்டாம்", "மூன்றாம்", "நான்காம்", "ஐந்தாம்"],
      schemeLine: (ord, name) => `${ord} திட்டம் ${name}.`,
      more: "மேலும் திட்டங்கள் பக்கத்திலுள்ள பட்டியலில் உள்ளன, தயவுசெய்து பாருங்கள்.",
    },
  };
  const t = NARRATION[languageCode] || NARRATION.en;
  const n = results.length;
  if (n === 0) {
    return {
      lines: [t.none],
      full: t.none,
    };
  }

  const lines = [t.count(n)];
  const ord = t.ord;
  const top = Math.min(3, n);
  for (let i = 0; i < top; i++) {
    lines.push(t.schemeLine(ord[i], results[i].scheme.scheme_name));
  }
  if (n > 3) {
    lines.push(t.more);
  }
  return { lines, full: lines.join(" ") };
}
