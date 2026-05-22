const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");

function loadBackendEnv() {
  const envPath = path.join(__dirname, ".env");
  const rootEnvPath = path.join(__dirname, "..", ".env");
  const content = fs.readFileSync(
    fs.existsSync(envPath) ? envPath : rootEnvPath,
    "utf8"
  );
  if (!content) return;
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadBackendEnv();

const {
  generateExplanation,
  generateSchemeSummary,
  generateChatResponse,
  translateSchemeContent,
} = require("./geminiService");
const {
  extractAge,
  extractOccupation,
  extractIncomeAmount,
} = require("./entityExtractor");
console.log(`GEMINI key loaded: ${Boolean(process.env.GEMINI_API_KEY)}`);
console.log(`GEMINI model: ${process.env.GEMINI_MODEL || "gemini-2.0-flash"}`);

const app = express();
const PORT = Number(process.env.PORT) || 3001;

const dataPath = path.join(__dirname, "cleaned_schemes.json");

function loadSchemes() {
  let raw;
  try {
    raw = fs.readFileSync(dataPath, "utf8");
  } catch (e) {
    console.error(
      `Cannot read ${dataPath}. Run the CSV processor or add cleaned_schemes.json.\n`,
      e.message
    );
    process.exit(1);
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    console.error(`Invalid JSON in ${dataPath}.\n`, e.message);
    process.exit(1);
  }
}

let schemes = loadSchemes();

app.use(cors());
app.use(express.json());

app.get("/schemes", (_req, res) => {
  res.json(schemes);
});

app.get("/schemes/:id", (req, res) => {
  const found = schemes.find((s) => s.id === req.params.id);
  if (!found) {
    return res.status(404).json({ error: "Scheme not found" });
  }
  res.json(found);
});

app.get("/search", (req, res) => {
  const q = String(req.query.q || "")
    .toLowerCase()
    .trim();
  if (!q) {
    return res.json([]);
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const results = schemes.filter((s) => {
    const hay = [s.scheme_name, s.category, ...(s.tags || [])]
      .join(" ")
      .toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
  res.json(results);
});

function fallbackExtract(text) {
  return {
    age: extractAge(text),
    occupation: extractOccupation(text),
    income: extractIncomeAmount(text),
  };
}

app.post("/ai/extract", async (req, res) => {
  const text = String(req.body?.text || "").trim();

  if (!text) {
    return res
      .status(400)
      .json({ error: "text is required", extracted: null, usedGemini: false });
  }
  return res.json({ extracted: fallbackExtract(text), usedGemini: false });
});

app.post("/ai/explain", async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const language = String(req.body?.language || "en");
  const userData = req.body?.userData || {};
  const schemes = Array.isArray(req.body?.schemes) ? req.body.schemes : [];

  if (!apiKey) {
    return res.json({ explanation: null, usedGemini: false, error: "Gemini not configured" });
  }

  try {
    const explanation = await generateExplanation({
      languageCode: language,
      profile: userData,
      matchedSchemes: schemes,
      apiKey,
    });
    res.json({ explanation, usedGemini: true });
  } catch (err) {
    res.json({ explanation: null, usedGemini: false, error: err.message });
  }
});

app.post("/ai/scheme-summary", async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const scheme = req.body?.scheme || {};
  const language = String(req.body?.language || "en");

  if (!apiKey) {
    return res.json({ summary: null, usedGemini: false, error: "Gemini not configured" });
  }

  try {
    const summary = await generateSchemeSummary({ scheme, languageCode: language, apiKey });
    res.json({ summary, usedGemini: true });
  } catch (err) {
    res.json({ summary: null, usedGemini: false, error: err.message });
  }
});

app.post("/ai/chat", async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const message = String(req.body?.message || "").trim();
  const language = String(req.body?.language || "en");

  if (!message) {
    return res.status(400).json({ reply: null, usedGemini: false, error: "message is required" });
  }
  if (!apiKey) {
    return res.json({ reply: null, usedGemini: false, error: "Gemini not configured" });
  }

  try {
    const schemesContext = schemes
      .map((s) => `- ${s.scheme_name} (${s.category || "no category"})`)
      .join("\n");
    const reply = await generateChatResponse({ message, languageCode: language, schemesContext, apiKey });
    res.json({ reply, usedGemini: true });
  } catch (err) {
    res.json({ reply: null, usedGemini: false, error: err.message });
  }
});

app.post("/ai/translate-scheme", async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const scheme = req.body?.scheme || {};
  const language = String(req.body?.language || "en");

  if (language === "en") {
    return res.json({ translated: scheme, usedGemini: false });
  }
  if (!apiKey) {
    return res.json({ translated: scheme, usedGemini: false, error: "Gemini not configured" });
  }

  try {
    const translated = await translateSchemeContent({ scheme, languageCode: language, apiKey });
    res.json({ translated, usedGemini: true });
  } catch (err) {
    res.json({ translated: scheme, usedGemini: false, error: err.message });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Gov schemes API listening on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`
Port ${PORT} is already in use.

Fix options:
  1) Free the port, then run npm start again:
     lsof -ti :${PORT} | xargs kill -9
  2) Or use another port (update frontend/vite.config.js proxy to match):
     PORT=3002 npm start
`);
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
