import { useEffect, useMemo, useState, useCallback } from "react";
import SchemeCard from "../components/SchemeCard.jsx";
import { fetchSchemes, searchSchemes } from "../api.js";
import { primeSpeechVoices, useVoiceSearch } from "../hooks/useSpeech.js";

export default function Home() {
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    primeSpeechVoices();
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchSchemes();
        if (!cancelled) setAll(data);
      } catch (e) {
        if (!cancelled) setErr(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const [searchResults, setSearchResults] = useState(null);

  const runSearch = useCallback(async (q) => {
    setQuery(q);
    if (!q.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const hits = await searchSchemes(q);
      setSearchResults(hits);
    } catch {
      setSearchResults([]);
    }
  }, []);

  const onVoiceResult = useCallback(
    (text) => {
      setQuery(text);
      runSearch(text);
    },
    [runSearch]
  );

  const { start: startVoice, supported: voiceOk } =
    useVoiceSearch(onVoiceResult);

  const categories = useMemo(() => {
    const s = new Set();
    all.forEach((x) => {
      if (x.category) s.add(x.category);
    });
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [all]);

  const baseList = searchResults !== null ? searchResults : all;
  const filtered = category
    ? baseList.filter((s) => s.category === category)
    : baseList;

  return (
    <div className="page home">
      <section className="panel">
        <div className="toolbar">
          <div className="search-row">
            <input
              type="search"
              className="input search-input"
              placeholder="Search by name, category, or tag…"
              value={query}
              onChange={(e) => {
                const v = e.target.value;
                setQuery(v);
                if (!v.trim()) setSearchResults(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") runSearch(query);
              }}
            />
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => runSearch(query)}
            >
              Search
            </button>
            {voiceOk ? (
              <button
                type="button"
                className="btn btn--mic"
                title="Speak to search"
                onClick={() => startVoice()}
              >
                🎤
              </button>
            ) : null}
          </div>
          <div className="filter-row">
            <label htmlFor="cat" className="filter-label">
              Category
            </label>
            <select
              id="cat"
              className="input select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading && <p className="muted">Loading schemes…</p>}
      {err && <p className="error">{err}</p>}

      {!loading && !err && (
        <p className="results-count">
          Showing <strong>{filtered.length}</strong> scheme
          {filtered.length === 1 ? "" : "s"}
          {searchResults !== null ? " (search)" : ""}
        </p>
      )}

      <div className="card-grid">
        {filtered.map((s) => (
          <SchemeCard key={s.id} scheme={s} />
        ))}
      </div>

      {!loading && !err && filtered.length === 0 && (
        <p className="muted">No schemes match your filters.</p>
      )}
    </div>
  );
}
