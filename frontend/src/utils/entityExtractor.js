/**
 * Rule-based extraction from speech transcripts (multilingual fallback).
 */

const OCCUPATION_RULES = [
  {
    value: "student",
    keys: [
      "student", "school", "college", "studying", "study", "learner", "class 10", "class 12", "undergraduate",
      "विद्यार्थी", "छात्र", "స్టూడెంట్", "విద్యార్థి", "மாணவர்",
    ],
  },
  {
    value: "farmer",
    keys: [
      "farmer", "farming", "agriculture", "cultivat", "crop", "paddy", "field",
      "किसान", "రైతు", "వ్యవసాయం", "விவசாயி",
    ],
  },
  {
    value: "worker",
    keys: [
      "worker", "labor", "labour", "construction", "factory", "daily wage", "mason", "plumber", "electrician",
      "मज़दूर", "मजदूर", "కార్మికుడు", "కూలీ", "தொழிலாளர்",
    ],
  },
  {
    value: "unemployed",
    keys: [
      "unemployed", "no job", "looking for work", "jobless",
      "बेरोजगार", "नौकरी नहीं", "నిరుద్యోగి", "ఉద్యోగం లేదు", "வேலைஇல்லா",
    ],
  },
  {
    value: "professional",
    keys: [
      "teacher", "doctor", "engineer", "nurse", "office", "software", "government job", "employed",
      "प्रोफेशनल", "डॉक्टर", "इंजीनियर", "ప్రొఫెషనల్", "డాక్టర్", "ఇంజనీర్", "நிபுணர்", "டாக்டர்", "பொறியாளர்",
    ],
  },
  {
    value: "business",
    keys: [
      "business", "shop", "self employed", "entrepreneur", "trader", "vendor",
      "व्यवसाय", "दुकान", "व्यापार", "వ్యాపారి", "వ్యాపారం", "வியாபாரம்", "கடை",
    ],
  },
];

const INCOME_RULES = [
  { value: "low", keys: ["low", "poor", "bpl", "below poverty", "very little", "minimum", "not much money"] },
  { value: "middle", keys: ["middle", "moderate", "average", "medium"] },
  { value: "high", keys: ["high", "rich", "wealthy", "well off", "upper", "good salary"] },
];

export function extractAge(text) {
  if (!text || typeof text !== "string") return null;
  const t = text.toLowerCase();
  const contextual = t.match(
    /(?:age\s*(?:is|:)?\s*|i am\s+|i'm\s+)?(\d{1,3})\s*(?:years?|yrs?|year old)\b/
  );
  if (contextual) {
    const n = parseInt(contextual[1], 10);
    if (n >= 5 && n <= 100) return n;
  }

  const nums = [...t.matchAll(/\b(\d{1,3})\b/g)];
  if (!nums.length) return null;
  for (const m of nums) {
    const raw = m[1];
    const n = parseInt(raw, 10);
    const idx = m.index || 0;
    const nearby = t.slice(Math.max(0, idx - 12), Math.min(t.length, idx + raw.length + 12));
    if (/(lakh|lakhs|lac|lacs|crore|cr|thousand|k)\b/.test(nearby)) continue;
    if (n >= 5 && n <= 100) return n;
  }
  return null;
}

export function extractOccupation(text) {
  if (!text || typeof text !== "string") return null;
  const t = text.toLowerCase();
  for (const { value, keys } of OCCUPATION_RULES) {
    if (keys.some((k) => t.includes(k))) return value;
  }
  if (/\bwork\b/.test(t) && !t.includes("student")) return "worker";
  return null;
}

export function extractIncomeCategory(text) {
  if (!text || typeof text !== "string") return null;
  const t = text.toLowerCase();
  for (const { value, keys } of INCOME_RULES) {
    if (keys.some((k) => t.includes(k))) return value;
  }
  return null;
}

export function extractIncomeAmount(text) {
  if (!text || typeof text !== "string") return null;
  const t = text.toLowerCase().replace(/,/g, " ");

  const croreMatch = t.match(/(\d+(?:\.\d+)?)\s*(crore|cr|करोड़|కోటి|கோடி)(?:\s|$)/);
  if (croreMatch) {
    return Math.round(Number(croreMatch[1]) * 10000000);
  }

  const lakhMatch = t.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|lacs|लाख|లక్ష|లక్షలు|லட்சம்|லட்ச)(?:\s|$)/);
  if (lakhMatch) {
    return Math.round(Number(lakhMatch[1]) * 100000);
  }

  const thousandMatch = t.match(/(\d+(?:\.\d+)?)\s*(thousand|k|हज़ार|हजार|వేలు|ஆயிரம்)(?:\s|$)/);
  if (thousandMatch) {
    return Math.round(Number(thousandMatch[1]) * 1000);
  }

  const plain = t.match(/\b(\d{4,9})\b/);
  if (plain) return Number(plain[1]);

  return null;
}
