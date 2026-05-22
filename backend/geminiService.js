const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

function stripCodeFences(text) {
  return String(text || "")
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function pickTextFromGeminiResponse(data) {
  return (
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("\n")
      .trim() || ""
  );
}

function safeJsonObjectParse(text) {
  const raw = stripCodeFences(text);
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGemini(prompt, apiKey) {
  const resp = await fetch(`${GEMINI_URL}?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
      },
    }),
  });

  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`Gemini request failed: ${resp.status} ${body}`);
  }
  return resp.json();
}

function normalizeExtraction(parsed) {
  const out = {
    age: null,
    occupation: null,
    income: null,
  };

  if (typeof parsed?.age === "number" && Number.isFinite(parsed.age)) {
    out.age = Math.round(parsed.age);
  }
  if (typeof parsed?.occupation === "string" && parsed.occupation.trim()) {
    out.occupation = parsed.occupation.trim().toLowerCase();
  }
  if (typeof parsed?.income === "number" && Number.isFinite(parsed.income)) {
    out.income = Math.round(parsed.income);
  }
  return out;
}

async function extractEntities(transcript, languageCode, apiKey) {
  const prompt = `
You are extracting user details for an Indian government scheme assistant. 
Return strict JSON only (no markdown, no prose):
{"age": number|null, "occupation": string|null, "income": number|null}

Rules:
- Extract from user transcript.
- Convert Indian units like "2 lakhs" to 200000.
- income must be annual amount in INR if inferable, else null.
- Missing values should be null.
- If multiple details are present, extract all.
- occupation must be one of: student, farmer, worker, unemployed, professional, business. If unsure, return null.
- IMPORTANT: If the transcript is off-topic, nonsense, mischief, or does not contain a real answer, return {"age":null,"occupation":null,"income":null}. Do not invent values.

Examples:
- "I am 25 and doctor, my income is 10 lakhs" => {"age":25,"occupation":"professional","income":1000000}
- "farmer and earning around 2 lakh" => {"age":null,"occupation":"farmer","income":200000}
- "no answer" => {"age":null,"occupation":null,"income":null}

Language hint: ${languageCode || "en"}
Transcript: ${transcript}
`.trim();

  const data = await callGemini(prompt, apiKey);
  const text = stripCodeFences(pickTextFromGeminiResponse(data));
  const parsed = safeJsonObjectParse(text);
  if (!parsed) throw new Error("Failed to parse Gemini extraction JSON");
  return normalizeExtraction(parsed);
}

async function generateExplanation({ languageCode, profile, matchedSchemes, apiKey }) {
  const prompt = `
Write a very short and simple explanation in language code: ${languageCode || "en"}.
Only use the provided user data and matched schemes.
Do not hallucinate, do not add facts not present.
Keep it under 4 sentences.

User data:
${JSON.stringify(profile)}

Matched schemes:
${JSON.stringify(
    (matchedSchemes || []).map((item) => ({
      id: item?.scheme?.id || item?.id,
      scheme_name: item?.scheme?.scheme_name || item?.scheme_name,
      reasons: item?.reasons || [],
    }))
  )}
`.trim();

  const data = await callGemini(prompt, apiKey);
  return pickTextFromGeminiResponse(data);
}

async function generateSchemeSummary({ scheme, languageCode, apiKey }) {
  const prompt = `
Summarize this Indian government scheme in simple language for a common citizen.
Language code: ${languageCode || "en"}
Keep it under 3 sentences. Do not add facts not present in the data.

Scheme name: ${scheme?.scheme_name || ""}
Description: ${scheme?.description || ""}
Benefits: ${scheme?.benefits || ""}
Eligibility: ${(scheme?.eligibility || []).join("; ")}
`.trim();

  const data = await callGemini(prompt, apiKey);
  return pickTextFromGeminiResponse(data);
}

async function generateChatResponse({ message, languageCode, schemesContext, apiKey }) {
  const prompt = `
You are a helpful assistant for Indian government welfare schemes.
Answer the user's question using ONLY the provided scheme data.
If the answer is not in the data, say you don't know.
Language code: ${languageCode || "en"}
Keep answers short and simple.

Scheme data (titles only for context):
${schemesContext}

User question: ${message}
`.trim();

  const data = await callGemini(prompt, apiKey);
  return pickTextFromGeminiResponse(data);
}

async function translateSchemeContent({ scheme, languageCode, apiKey }) {
  if (!scheme || !languageCode || languageCode === "en") return scheme;
  const prompt = `
Translate the scheme data to language code: ${languageCode}.
Return strict JSON only with the same structure and keys:
{
  "scheme_name": string,
  "description": string,
  "benefits": string,
  "eligibility": string[],
  "application_process": string[],
  "documents": string[],
  "tags": string[],
  "category": string
}
Rules:
- Keep facts unchanged.
- Translate naturally for common users.
- Do not add or remove list items.

Input data:
${JSON.stringify({
    scheme_name: scheme?.scheme_name || "",
    description: scheme?.description || "",
    benefits: scheme?.benefits || "",
    eligibility: scheme?.eligibility || [],
    application_process: scheme?.application_process || [],
    documents: scheme?.documents || [],
    tags: scheme?.tags || [],
    category: scheme?.category || "",
  })}
`.trim();

  const data = await callGemini(prompt, apiKey);
  const text = stripCodeFences(pickTextFromGeminiResponse(data));
  const parsed = safeJsonObjectParse(text);
  if (!parsed) throw new Error("Failed to parse translation JSON");
  return {
    scheme_name: typeof parsed.scheme_name === "string" ? parsed.scheme_name : scheme?.scheme_name || "",
    description: typeof parsed.description === "string" ? parsed.description : scheme?.description || "",
    benefits: typeof parsed.benefits === "string" ? parsed.benefits : scheme?.benefits || "",
    eligibility: Array.isArray(parsed.eligibility) ? parsed.eligibility.map((x) => String(x)) : scheme?.eligibility || [],
    application_process: Array.isArray(parsed.application_process)
      ? parsed.application_process.map((x) => String(x))
      : scheme?.application_process || [],
    documents: Array.isArray(parsed.documents) ? parsed.documents.map((x) => String(x)) : scheme?.documents || [],
    tags: Array.isArray(parsed.tags) ? parsed.tags.map((x) => String(x)) : scheme?.tags || [],
    category: typeof parsed.category === "string" ? parsed.category : scheme?.category || "",
  };
}

module.exports = {
  extractEntities,
  generateExplanation,
  generateSchemeSummary,
  generateChatResponse,
  translateSchemeContent,
  normalizeExtraction,
};
