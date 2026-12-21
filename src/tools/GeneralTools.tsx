import React, { useEffect, useState } from "react";
import { Select } from "antd";
import { ArrowDown, ArrowUp, Keyboard, Plus, Trash2 } from "lucide-react";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { CopyButton, Output, TextArea } from "../components/ToolChrome";
import type { Result } from "../utils";
import { executePipeline, PIPELINE_OPS, type PipelineOpId, type PipelineStep } from "../utils-pro";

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

/* =========================================================================
 * CyberChef-style Local Data Pipeline / Recipe Builder
 * ========================================================================= */

const PIPELINE_PRESETS: Array<{ label: string; sample: string; steps: Array<{ op: PipelineOpId; arg?: string; arg2?: string }> }> = [
  {
    label: "URL Decode → Base64 Decode → JSON Format",
    sample: "eyJuYW1lIjoiRGV2VXRpbHMiLCJsb2NhbCI6dHJ1ZX0%3D",
    steps: [{ op: "url-decode" }, { op: "base64-decode" }, { op: "json-format" }],
  },
  {
    label: "Base64 → Gunzip → JSON Format",
    sample: "H4sIAAAAAAAAA6tWSsvPVbJSSkktKc3JzFNQ0lECcYoSizPyS1JzgZyg/JLMvPRivaT8PL1SXb1SJSUdoHBFHaXYWgCZsCpqPwAAAA==",
    steps: [{ op: "gzip-decompress" }, { op: "json-format" }],
  },
  {
    label: "JSON Minify → Gzip → Base64",
    sample: '{\n  "service": "devutils",\n  "local": true\n}',
    steps: [{ op: "json-minify" }, { op: "gzip-compress" }],
  },
  {
    label: "Trim → Deduplicate → Sort Lines",
    sample: "banana\napple\ncherry\napple\nbanana",
    steps: [{ op: "trim" }, { op: "unique-lines" }, { op: "sort-lines" }],
  },
];

export function DataPipelineTool() {
  const { t } = useI18n();
  const [input, setInput] = useToolInput("data-pipeline", PIPELINE_PRESETS[0].sample);
  const [steps, setSteps] = useState<PipelineStep[]>([
    { id: "s-1", op: "url-decode", enabled: true },
    { id: "s-2", op: "base64-decode", enabled: true },
    { id: "s-3", op: "json-format", enabled: true },
  ]);
  const [nextOp, setNextOp] = useState<PipelineOpId>("json-format");
  const [finalResult, setFinalResult] = useState<Result<string>>({ ok: true, value: "" });
  const [trace, setTrace] = useState<Array<{ stepId: string; ok: boolean; preview: string; error?: string }>>([]);

  useEffect(() => {
    let canceled = false;
    executePipeline(input, steps).then((res) => {
      if (!canceled) {
        setFinalResult(res.final);
        setTrace(res.trace);
      }
    });
    return () => {
      canceled = true;
    };
  }, [input, steps]);

  const addStep = (op: PipelineOpId) => {
    const def = PIPELINE_OPS.find((o) => o.id === op);
    setSteps((prev) => [
      ...prev,
      { id: `s-${Date.now()}-${Math.random()}`, op, arg: def?.defaultArg, arg2: "", enabled: true },
    ]);
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    setSteps((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const applyPreset = (preset: (typeof PIPELINE_PRESETS)[number]) => {
    setInput(preset.sample);
    setSteps(
      preset.steps.map((s, idx) => ({
        id: `p-${Date.now()}-${idx}`,
        op: s.op,
        arg: s.arg,
        arg2: s.arg2,
        enabled: true,
      }))
    );
  };

  return (
    <div className="stacked-tool">
      <div className="controls-panel">
        <div className="options-row">
          <label className="field wide-field">
            <span>{t("toolDetails.pipeline.addStep")}</span>
            <Select
              className="ant-control"
              size="large"
              showSearch
              value={nextOp}
              onChange={(val) => setNextOp(val as PipelineOpId)}
              options={PIPELINE_OPS.map((o) => ({ value: o.id, label: `[${o.group}] ${o.label}` }))}
            />
          </label>
          <button type="button" className="primary-action flush" onClick={() => addStep(nextOp)}>
            <Plus size={16} /> {t("toolDetails.pipeline.addStep")}
          </button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <span className="option-label" style={{ marginRight: 4 }}>{t("toolDetails.pipeline.presets")}:</span>
          {PIPELINE_PRESETS.map((preset) => (
            <button key={preset.label} type="button" className="secondary-action" onClick={() => applyPreset(preset)}>
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pipeline-grid">
        <TextArea label={t("common.input")} value={input} setValue={setInput} allowFile />

        <div className="options-panel" style={{ marginBottom: 0 }}>
          <div className="field-header">
            <span>{t("toolDetails.pipeline.recipe")} ({steps.filter((s) => s.enabled).length})</span>
          </div>
          {steps.length === 0 ? (
            <div className="notice" style={{ margin: 0 }}>{t("toolDetails.pipeline.emptyRecipe")}</div>
          ) : (
            <div className="pipeline-steps">
              {steps.map((step, index) => {
                const def = PIPELINE_OPS.find((o) => o.id === step.op);
                const stepTrace = trace.find((tr) => tr.stepId === step.id);
                return (
                  <div key={step.id} className={`pipeline-step-card ${!step.enabled ? "disabled" : ""} ${stepTrace && !stepTrace.ok ? "errored" : ""}`}>
                    <div className="pipeline-step-head">
                      <label className="checkbox-field">
                        <input
                          type="checkbox"
                          checked={step.enabled}
                          onChange={(e) =>
                            setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, enabled: e.target.checked } : s)))
                          }
                        />
                        <strong>{index + 1}. {def?.label ?? step.op}</strong>
                      </label>
                      <div className="toolbar-actions">
                        <button type="button" className="icon-button" disabled={index === 0} onClick={() => moveStep(index, -1)}>
                          <ArrowUp size={14} />
                        </button>
                        <button type="button" className="icon-button" disabled={index === steps.length - 1} onClick={() => moveStep(index, 1)}>
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => setSteps((prev) => prev.filter((s) => s.id !== step.id))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {def?.argLabel && (
                      <div className="options-row" style={{ gap: 8 }}>
                        <input
                          value={step.arg ?? ""}
                          placeholder={def.argLabel}
                          onChange={(e) =>
                            setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, arg: e.target.value } : s)))
                          }
                        />
                        {def.arg2Label && (
                          <input
                            value={step.arg2 ?? ""}
                            placeholder={def.arg2Label}
                            onChange={(e) =>
                              setSteps((prev) => prev.map((s) => (s.id === step.id ? { ...s, arg2: e.target.value } : s)))
                            }
                          />
                        )}
                      </div>
                    )}

                    {stepTrace && (
                      <div className={`pipeline-step-trace ${stepTrace.ok ? "" : "error-text"}`}>
                        {stepTrace.ok ? stepTrace.preview || "(empty)" : stepTrace.error}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Output result={finalResult} />
      </div>
    </div>
  );
}
