import React, { useEffect, useState } from "react";
import { Keyboard } from "lucide-react";
import { useI18n } from "../i18n";
import { CopyButton, Output } from "../components/ToolChrome";

interface CapturedKey {
  key: string;
  code: string;
  keyCode: number;
  which: number;
  location: number;
  locationLabel: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  timestamp: number;
}

const LOCATION_LABELS: Record<number, string> = {
  0: "Standard (0)",
  1: "Left (1)",
  2: "Right (2)",
  3: "Numpad (3)",
};

export function KeycodeInspectorTool() {
  const { t } = useI18n();
  const [current, setCurrent] = useState<CapturedKey | null>(null);
  const [history, setHistory] = useState<CapturedKey[]>([]);
  const [preventDefaults, setPreventDefaults] = useState(true);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Allow Cmd+K / Ctrl+K command palette to still work
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;

      if (preventDefaults) {
        event.preventDefault();
      }

      const captured: CapturedKey = {
        key: event.key,
        code: event.code,
        keyCode: event.keyCode,
        which: event.which,
        location: event.location,
        locationLabel: LOCATION_LABELS[event.location] ?? String(event.location),
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        repeat: event.repeat,
        timestamp: Date.now(),
      };
      setCurrent(captured);
      setHistory((prev) => [captured, ...prev].slice(0, 12));
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preventDefaults]);

  const jsSnippet = current
    ? [
        `window.addEventListener("keydown", (e) => {`,
        `  if (${[
          current.metaKey ? "e.metaKey" : "",
          current.ctrlKey ? "e.ctrlKey" : "",
          current.altKey ? "e.altKey" : "",
          current.shiftKey ? "e.shiftKey" : "",
          `e.code === ${JSON.stringify(current.code)}`,
        ]
          .filter(Boolean)
          .join(" && ")}) {`,
        `    e.preventDefault();`,
        `    // Handle ${current.key === " " ? "Space" : current.key}`,
        `  }`,
        `});`,
      ].join("\n")
    : "";

  const displayKey = current ? (current.key === " " ? "Space" : current.key) : "";

  return (
    <div className="stacked-tool">
      <div className="keycode-stage" tabIndex={0}>
        {current ? (
          <>
            <div className="keycode-big-badge">{displayKey}</div>
            <div className="keycode-sub-meta">
              <code>event.code = {JSON.stringify(current.code)}</code>
              <code>event.key = {JSON.stringify(current.key)}</code>
              <code>event.keyCode = {current.keyCode}</code>
            </div>
            <div className="keycode-modifiers">
              <span className={`status-pill ${current.metaKey ? "badge-success" : "badge-neutral"}`}>⌘ Meta</span>
              <span className={`status-pill ${current.ctrlKey ? "badge-success" : "badge-neutral"}`}>⌃ Ctrl</span>
              <span className={`status-pill ${current.altKey ? "badge-success" : "badge-neutral"}`}>⌥ Alt</span>
              <span className={`status-pill ${current.shiftKey ? "badge-success" : "badge-neutral"}`}>⇧ Shift</span>
            </div>
          </>
        ) : (
          <div className="keycode-empty">
            <Keyboard size={42} />
            <strong>{t("toolDetails.keycode.promptTitle")}</strong>
            <span>{t("toolDetails.keycode.promptSubtitle")}</span>
          </div>
        )}
        <label className="checkbox-field" style={{ marginTop: 12 }}>
          <input type="checkbox" checked={preventDefaults} onChange={(e) => setPreventDefaults(e.target.checked)} />
          <span>Prevent browser default shortcuts while inspecting</span>
        </label>
      </div>

      {current && (
        <div className="tool-grid two">
          <div className="options-panel" style={{ marginBottom: 0 }}>
            <div className="info-card-header">
              <div className="info-card-title">
                <Keyboard size={18} />
                <span>KeyboardEvent Properties</span>
              </div>
            </div>
            <div className="info-list">
              {[
                { label: "event.key", value: JSON.stringify(current.key) },
                { label: "event.code", value: current.code },
                { label: "event.keyCode (deprecated)", value: String(current.keyCode) },
                { label: "event.which (deprecated)", value: String(current.which) },
                { label: "event.location", value: current.locationLabel },
                { label: "event.repeat", value: String(current.repeat) },
              ].map((row) => (
                <div className="info-row" key={row.label}>
                  <div className="label">{row.label}</div>
                  <div className="value">{row.value}</div>
                  <div className="row-action">
                    <CopyButton value={row.value} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Output label={t("toolDetails.keycode.snippet")} result={{ ok: true, value: jsSnippet }} />
        </div>
      )}

      {history.length > 0 && (
        <div className="options-panel">
          <div className="field-header">
            <span>{t("toolDetails.keycode.history")}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {history.map((item, idx) => (
              <button
                key={`${item.timestamp}-${idx}`}
                type="button"
                className="secondary-action"
                onClick={() => setCurrent(item)}
              >
                <code>{item.key === " " ? "Space" : item.key}</code>
                <span style={{ color: "var(--subtle)", fontSize: "0.78rem" }}>{item.code}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
