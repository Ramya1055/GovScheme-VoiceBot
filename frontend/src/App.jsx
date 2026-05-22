import { Routes, Route, Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import Home from "./pages/Home.jsx";
import SchemeDetail from "./pages/SchemeDetail.jsx";
import VoiceAssistant from "./pages/VoiceAssistant.jsx";
import { sendChatMessage } from "./api.js";

function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: "assistant", text: "Hi! Ask me anything about government schemes." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const res = await sendChatMessage({ message: text, language: "en" });
      setMessages((m) => [
        ...m,
        { role: "assistant", text: res?.reply || "Sorry, I couldn't answer that." },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: "assistant", text: "Something went wrong. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  }, [input, loading]);

  return (
    <>
      <button
        type="button"
        className="chat-float-btn"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle chat"
      >
        {open ? "✕" : "💬"}
      </button>

      {open && (
        <div className="chat-panel">
          <div className="chat-header">
            <strong>Scheme Assistant</strong>
            <span className="chat-badge">AI</span>
          </div>
          <div className="chat-messages">
            {messages.map((msg, i) => (
              <div key={i} className={`chat-bubble chat-bubble--${msg.role}`}>
                {msg.text}
              </div>
            ))}
            {loading && (
              <div className="chat-bubble chat-bubble--assistant">
                <em>Typing…</em>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
          <div className="chat-input-row">
            <input
              type="text"
              className="chat-input"
              placeholder="Ask about schemes…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSend();
              }}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleSend}
              disabled={loading || !input.trim()}
            >
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <div className="app">
      <header className="header">
        <Link to="/" className="logo">
          Bharat Schemes
        </Link>
        <p className="tagline">
          Discover government schemes — listen on the go
        </p>
        <nav className="header-nav">
          <Link to="/">Browse</Link>
          <Link to="/assistant">Voice assistant</Link>
        </nav>
      </header>
      <main className="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/assistant" element={<VoiceAssistant />} />
          <Route path="/scheme/:id" element={<SchemeDetail />} />
        </Routes>
      </main>
      <footer className="footer">
        Data is summarized for readability. Verify details on official portals.
      </footer>
      <ChatWidget />
    </div>
  );
}
