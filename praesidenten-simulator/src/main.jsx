import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./game/install.js";
import { DEVELOPER, GAME_TITLE } from "./data.js";

class ErrorBoundary extends React.Component {
  constructor(p) {
    super(p);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err, info) {
    console.error("Spielfehler:", err, info);
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="crash">
        <h1 className="h1">Da ist etwas schiefgelaufen</h1>
        <p className="text-mute">{String(this.state.err?.message || this.state.err)}</p>
        <div className="flex gap-2 flex-wrap justify-center">
          <button className="btn btn-primary" onClick={() => this.setState({ err: null })}>
            Erneut versuchen
          </button>
          <button
            className="btn btn-danger"
            onClick={() => {
              try {
                localStorage.removeItem("praesim-save-v3");
              } catch (e) {
                /* egal */
              }
              location.reload();
            }}
          >
            Spielstand zurücksetzen
          </button>
        </div>
        <p className="text-[12px] text-mute">
          {GAME_TITLE} · Spieleentwickler: {DEVELOPER}
        </p>
      </div>
    );
  }
}

function start(data) {
  const el = document.getElementById("root");
  createRoot(el).render(
    <ErrorBoundary>
      <App initial={data || {}} />
    </ErrorBoundary>
  );
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});

if (window.__PWA__ && "serviceWorker" in navigator && !window.Capacitor) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
