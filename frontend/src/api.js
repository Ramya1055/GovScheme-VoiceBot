const base = "";

export async function fetchSchemes() {
  const r = await fetch(`${base}/schemes`);
  if (!r.ok) throw new Error("Failed to load schemes");
  return r.json();
}

export async function fetchScheme(id) {
  const r = await fetch(`${base}/schemes/${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error("Scheme not found");
  return r.json();
}

export async function searchSchemes(q) {
  if (!q.trim()) return [];
  const r = await fetch(
    `${base}/search?q=${encodeURIComponent(q.trim())}`
  );
  if (!r.ok) throw new Error("Search failed");
  return r.json();
}

export async function extractEntitiesByRules(payload) {
  const r = await fetch(`${base}/ai/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("Extraction failed");
  return r.json();
}

export async function generateEligibilityExplanation(payload) {
  const r = await fetch(`${base}/ai/explain`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("Explanation failed");
  return r.json();
}

export async function fetchSchemeSummary(payload) {
  const r = await fetch(`${base}/ai/scheme-summary`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("Summary failed");
  return r.json();
}

export async function sendChatMessage(payload) {
  const r = await fetch(`${base}/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("Chat failed");
  return r.json();
}

export async function translateScheme(payload) {
  const r = await fetch(`${base}/ai/translate-scheme`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("Translate failed");
  return r.json();
}
