import React, { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "antd";
import {
  Check,
  Clipboard,
  ClipboardPaste,
  Download,
  FileUp,
  Minus,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useI18n } from "../i18n";
import { useToolInput, useToolTransfer } from "../context/ToolTransferContext";
import type { Result } from "../utils";

export function downloadFile(content: string, filename: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function safeCopyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through to textarea copy fallback
  }
  try {
    const el = document.createElement("textarea");
    el.value = value;
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({ value, title }: { value: string; title?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (!value) return;
    const ok = await safeCopyText(value);
    if (ok) {
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1200);
    }
  };

  return (
    <button
      type="button"
      className="icon-button"
      onClick={handleCopy}
      disabled={!value}
      title={copied ? t("common.copied") : title ?? t("common.copy")}
    >
      {copied ? <Check size={16} /> : <Clipboard size={16} />}
    </button>
  );
}

const CHAIN_TARGETS = [
  "data-pipeline",
  "json-formatter",
  "json-yaml",
  "json-toml",
  "json-csv",
  "json-xml",
  "env-converter",
  "case-converter",
  "base64-coder",
  "gzip-coder",
  "aes-crypto",
  "url-coder",
  "jwt-decoder",
  "hash-generator",
  "text-toolkit",
  "list-comparer",
  "string-inspector",
  "text-diff",
  "hex-ascii",
  "html-entities",
  "backslash-escape",
  "date-converter",
  "url-parser-builder",
  "qr-coder",
  "svg-tools",
  "docker-compose-converter",
];

export function SendToToolButton({ value }: { value: string }) {
  const { t, getToolTranslation } = useI18n();
  const { openToolWithInput } = useToolTransfer();

  if (!value) return null;

  return (
    <Select
      size="small"
      className="send-to-select"
      placeholder={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <Send size={12} /> {t("common.sendToTool")}
        </span>
      }
      value={null}
      onChange={(toolId: string | null) => {
        if (toolId) openToolWithInput(toolId, value);
      }}
      popupMatchSelectWidth={false}
      options={CHAIN_TARGETS.map((id) => ({
        value: id,
        label: getToolTranslation(id).title,
      }))}
    />
  );
}

export function TextArea({
  label,
  value,
  setValue,
  placeholder,
  sample,
  allowFile,
  extraActions,
}: {
  label: string;
  value: string;
  setValue: (value: string) => void;
  placeholder?: string;
  sample?: string;
  allowFile?: boolean;
  extraActions?: React.ReactNode;
}) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setValue(text);
    } catch {
      // Clipboard read permission denied
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setValue(text);
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="field">
      <div className="field-header">
        <span>{label}</span>
        <div className="toolbar-actions">
          {extraActions}
          {allowFile && (
            <>
              <input ref={fileRef} type="file" style={{ display: "none" }} onChange={handleFile} />
              <button
                type="button"
                className="icon-button"
                onClick={() => fileRef.current?.click()}
                title={t("common.loadFile")}
              >
                <FileUp size={15} />
              </button>
            </>
          )}
          <button type="button" className="icon-button" onClick={handlePaste} title={t("common.paste")}>
            <ClipboardPaste size={15} />
          </button>
          {sample !== undefined && (
            <button type="button" className="icon-button" onClick={() => setValue(sample)} title={t("common.sample")}>
              <Sparkles size={15} />
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={() => setValue("")}
            disabled={!value}
            title={t("common.clear")}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
      />
    </div>
  );
}

export interface StepperProps {
  label: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
}

export function Stepper({ label, value, onChange, min = 1, max = 100 }: StepperProps) {
  const handleDecrement = () => {
    if (value > min) onChange(value - 1);
  };

  const handleIncrement = () => {
    if (value < max) onChange(value + 1);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (!Number.isNaN(val)) {
      onChange(Math.max(min, Math.min(max, val)));
    }
  };

  return (
    <div className="field">
      <span className="stepper-label">{label}</span>
      <div className="stepper-control">
        <button
          className="stepper-btn"
          onClick={handleDecrement}
          disabled={value <= min}
          type="button"
          title="Decrease"
        >
          <Minus size={14} />
        </button>
        <input
          type="text"
          className="stepper-input"
          value={value}
          onChange={handleChange}
          inputMode="numeric"
          pattern="[0-9]*"
        />
        <button
          className="stepper-btn"
          onClick={handleIncrement}
          disabled={value >= max}
          type="button"
          title="Increase"
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

export function Output({
  result,
  label,
  downloadName,
  showChain = true,
  extraActions,
}: {
  result: Result<string>;
  label?: string;
  downloadName?: string;
  showChain?: boolean;
  extraActions?: React.ReactNode;
}) {
  const { t } = useI18n();
  const displayLabel = label ?? t("common.output");
  const value = result.ok ? result.value : "";

  return (
    <div className="output-block">
      <div className="output-bar">
        <span>{displayLabel}</span>
        <div className="toolbar-actions">
          {extraActions}
          {showChain && value && <SendToToolButton value={value} />}
          {downloadName && (
            <button
              type="button"
              className="icon-button"
              onClick={() => downloadFile(value, downloadName)}
              disabled={!value}
              title={t("common.download")}
            >
              <Download size={16} />
            </button>
          )}
          <CopyButton value={value} />
        </div>
      </div>
      {result.ok ? <pre>{value}</pre> : <div className="error">{result.error}</div>}
    </div>
  );
}

export function StructuredTool({
  controls,
  input,
  setInput,
  result,
  sample,
  downloadName,
}: {
  controls?: React.ReactNode;
  input: string;
  setInput: (value: string) => void;
  result: Result<string>;
  sample?: string;
  downloadName?: string;
}) {
  const { t } = useI18n();
  return (
    <div>
      {controls && <div className="controls">{controls}</div>}
      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample={sample} allowFile />
        <Output result={result} downloadName={downloadName} />
      </div>
    </div>
  );
}

export function SingleTransform({
  toolId,
  sample,
  transform,
  downloadName,
}: {
  toolId: string;
  sample: string;
  transform: (input: string) => Result<string>;
  downloadName?: string;
}) {
  const { t } = useI18n();
  const [input, setInput] = useToolInput(toolId, sample);
  const result = useMemo(() => transform(input), [input, transform]);

  return (
    <div className="tool-grid two">
      <TextArea label={t("common.input")} value={input} setValue={setInput} sample={sample} allowFile />
      <Output result={result} downloadName={downloadName} />
    </div>
  );
}

export function DualTransform({
  toolId,
  titleA,
  titleB,
  sample,
  toB,
  toA,
}: {
  toolId: string;
  titleA: string;
  titleB: string;
  sample: string;
  toB: (input: string) => Result<string>;
  toA: (input: string) => Result<string>;
}) {
  const { t } = useI18n();
  const [left, setLeft] = useToolInput(toolId, sample);
  const [right, setRight] = useState(() => {
    const initial = toB(left);
    return initial.ok ? initial.value : "";
  });
  const [error, setError] = useState<string | null>(null);

  const convertLeftToRight = () => {
    const res = toB(left);
    if (res.ok) {
      setRight(res.value);
      setError(null);
    } else {
      setError(`${titleA} → ${titleB}: ${res.error}`);
    }
  };

  const convertRightToLeft = () => {
    const res = toA(right);
    if (res.ok) {
      setLeft(res.value);
      setError(null);
    } else {
      setError(`${titleB} → ${titleA}: ${res.error}`);
    }
  };

  return (
    <div className="stacked-tool">
      {error && <div className="error compact-error">{error}</div>}
      <div className="tool-grid two">
        <div>
          <TextArea
            label={titleA}
            value={left}
            setValue={(v) => {
              setLeft(v);
              setError(null);
            }}
            sample={sample}
            allowFile
            extraActions={<CopyButton value={left} />}
          />
          <button type="button" className="primary-action" onClick={convertLeftToRight}>
            {t("common.convertTo", { target: titleB })}
          </button>
        </div>
        <div>
          <TextArea
            label={titleB}
            value={right}
            setValue={(v) => {
              setRight(v);
              setError(null);
            }}
            allowFile
            extraActions={<CopyButton value={right} />}
          />
          <button type="button" className="primary-action" onClick={convertRightToLeft}>
            {t("common.convertTo", { target: titleA })}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EncodeDecodeTool({
  toolId,
  encode,
  decode,
  sample,
}: {
  toolId: string;
  encode: (input: string) => string;
  decode: (input: string) => Result<string>;
  sample: string;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [encodeInput, setEncodeInput] = useToolInput(toolId, sample);
  const [decodeInput, setDecodeInput] = useState(() => encode(encodeInput));

  const input = mode === "encode" ? encodeInput : decodeInput;
  const setInput = (val: string) => {
    if (mode === "encode") setEncodeInput(val);
    else setDecodeInput(val);
  };

  const result = useMemo(() => {
    return mode === "encode" ? { ok: true as const, value: encode(encodeInput) } : decode(decodeInput);
  }, [mode, encodeInput, decodeInput, encode, decode]);

  const handleModeChange = (newMode: "encode" | "decode") => {
    if (newMode === "decode") {
      setDecodeInput(encode(encodeInput));
    } else {
      const decoded = decode(decodeInput);
      if (decoded.ok) setEncodeInput(decoded.value);
    }
    setMode(newMode);
  };

  return (
    <>
      <div className="segmented wide">
        <button type="button" className={mode === "encode" ? "selected" : ""} onClick={() => handleModeChange("encode")}>
          {t("common.encode")}
        </button>
        <button type="button" className={mode === "decode" ? "selected" : ""} onClick={() => handleModeChange("decode")}>
          {t("common.decode")}
        </button>
      </div>
      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample={mode === "encode" ? sample : encode(sample)} allowFile />
        <Output result={result} />
      </div>
    </>
  );
}
