import React, { useEffect, useMemo, useRef, useState } from "react";
import { Segmented, Select } from "antd";
import { Check, Download, FileUp, RotateCcw } from "lucide-react";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { CopyButton, Output, Stepper, TextArea, downloadFile } from "../components/ToolChrome";
import {
  digestBytes,
  digests,
  generateSshKeyPair,
  hmacDigests,
  loremIpsum,
  password,
  randomStrings,
  uuidList,
  type IdKind,
  type Result,
} from "../utils";
import { shellQuote } from "../utils-extra";
import { analyzePassword, inspectId } from "../utils-pro";

/* =========================================================================
 * Hash Generator (MD5, CRC32, SHA-1/256/384/512, HMAC, File Drop)
 * ========================================================================= */

export function HashTool() {
  const { t } = useI18n();
  const [input, setInput] = useToolInput("hash-generator", "DevUtils");
  const [hmacSecret, setHmacSecret] = useState("");
  const [output, setOutput] = useState<Result<string>>({ ok: true, value: "" });
  const [fileInfo, setFileInfo] = useState<{ name: string; size: number; result: Result<string> } | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let canceled = false;
    const compute = async () => {
      try {
        const plain = await digests(input);
        const combined: Record<string, string> = { ...plain };
        if (hmacSecret) {
          const hmacs = await hmacDigests(input, hmacSecret);
          Object.assign(combined, hmacs);
        }
        if (!canceled) {
          setOutput({ ok: true, value: JSON.stringify(combined, null, 2) });
        }
      } catch (error) {
        if (!canceled) {
          setOutput({ ok: false, error: error instanceof Error ? error.message : String(error) });
        }
      }
    };
    compute();
    return () => {
      canceled = true;
    };
  }, [input, hmacSecret]);

  const hashFile = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = await digestBytes(bytes);
      setFileInfo({
        name: file.name,
        size: file.size,
        result: {
          ok: true,
          value: JSON.stringify({ file: file.name, bytes: file.size, ...res }, null, 2),
        },
      });
    } catch (error) {
      setFileInfo({
        name: file.name,
        size: file.size,
        result: { ok: false, error: error instanceof Error ? error.message : "Failed to hash file." },
      });
    }
  };

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal">
        <label className="field wide-field">
          <span>{t("toolDetails.hash.hmacSecret")}</span>
          <input
            value={hmacSecret}
            onChange={(e) => setHmacSecret(e.target.value)}
            placeholder={t("toolDetails.hash.hmacPlaceholder")}
          />
        </label>
        <input
          ref={fileRef}
          type="file"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) hashFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className={`secondary-action ${dragActive ? "drag-active" : ""}`}
          style={{ height: 44 }}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) hashFile(dropped);
          }}
        >
          <FileUp size={16} /> {t("toolDetails.hash.dropFileTitle")}
        </button>
      </div>

      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample="DevUtils" allowFile />
        <div className="preview-stack">
          <Output result={output} />
          {fileInfo && <Output label={`${t("toolDetails.hash.fileDigests")}: ${fileInfo.name}`} result={fileInfo.result} />}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * UUID / ULID / NanoID Generator
 * ========================================================================= */

export function UuidTool() {
  const { t } = useI18n();
  const [transferred] = useToolInput("uuid-generator", "");
  const [tab, setTab] = useState<"generate" | "inspect">(() => (transferred.trim() ? "inspect" : "generate"));
  const [inspectInput, setInspectInput] = useState(() => transferred || uuidList(1, false, "uuidv7"));
  const [kind, setKind] = useState<IdKind>("uuidv4");
  const [count, setCount] = useState(5);
  const [upper, setUpper] = useState(false);
  const [nonce, setNonce] = useState(0);
  const value = useMemo(() => uuidList(count, upper, kind), [count, upper, kind, nonce]);
  const inspected = useMemo(() => inspectId(inspectInput), [inspectInput]);

  useEffect(() => {
    if (transferred.trim()) {
      setInspectInput(transferred);
      setTab("inspect");
    }
  }, [transferred]);

  return (
    <div className="stacked-tool">
      <div className="segmented wide">
        <button type="button" className={tab === "generate" ? "selected" : ""} onClick={() => setTab("generate")}>
          {t("common.generate")}
        </button>
        <button type="button" className={tab === "inspect" ? "selected" : ""} onClick={() => setTab("inspect")}>
          Inspect / Decode
        </button>
      </div>

      {tab === "generate" ? (
        <div className="tool-grid two">
          <div className="options-block">
            <div className="field-header">
              <span>{t("common.options")}</span>
            </div>
            <div className="options-container">
              <label className="field">
                <span>Format</span>
                <Segmented
                  className="ant-control compact-segmented"
                  block
                  size="large"
                  value={kind}
                  onChange={(val) => setKind(val as IdKind)}
                  options={[
                    { value: "uuidv4", label: "UUID v4" },
                    { value: "uuidv7", label: "UUID v7" },
                    { value: "ulid", label: "ULID" },
                    { value: "nanoid", label: "NanoID" },
                  ]}
                />
              </label>
              <Stepper label={t("common.count")} value={count} onChange={setCount} min={1} max={100} />
              {kind !== "nanoid" && (
                <label className="checkbox-field">
                  <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
                  <span>{t("common.uppercase")}</span>
                </label>
              )}
              <button type="button" className="primary-action" onClick={() => setNonce((current) => current + 1)}>
                <RotateCcw size={15} /> {t("common.regenerate")}
              </button>
            </div>
          </div>
          <Output result={{ ok: true, value }} />
        </div>
      ) : (
        <div className="tool-grid two">
          <TextArea
            label="UUID or ULID"
            value={inspectInput}
            setValue={setInspectInput}
            placeholder="Paste any UUID v1/v4/v7 or ULID to extract version, variant, and timestamp"
          />
          <Output
            label="Decoded Metadata"
            result={inspected.ok ? { ok: true, value: JSON.stringify(inspected.value, null, 2) } : inspected}
          />
        </div>
      )}
    </div>
  );
}

/* =========================================================================
 * Random String Generator
 * ========================================================================= */

export function RandomStringTool() {
  const { t } = useI18n();
  const alphabets = {
    alphanumeric: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
    url: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
    hex: "0123456789abcdef",
    numeric: "0123456789",
  };
  const [length, setLength] = useState(32);
  const [count, setCount] = useState(5);
  const [preset, setPreset] = useState<keyof typeof alphabets>("url");
  const [customAlphabet, setCustomAlphabet] = useState("");
  const [nonce, setNonce] = useState(0);
  const alphabet = customAlphabet || alphabets[preset];
  const result = useMemo(() => randomStrings(length, count, alphabet), [alphabet, count, length, nonce]);

  return (
    <div className="tool-grid two">
      <div className="options-block">
        <div className="field-header">
          <span>{t("common.options")}</span>
        </div>
        <div className="options-container">
          <Stepper label={t("common.length")} value={length} onChange={setLength} min={1} max={512} />
          <Stepper label={t("common.count")} value={count} onChange={setCount} min={1} max={200} />
          <label className="field">
            <span>Preset</span>
            <Select
              className="ant-control"
              size="large"
              value={preset}
              onChange={setPreset}
              disabled={Boolean(customAlphabet)}
              options={[
                { value: "url", label: "URL-safe" },
                { value: "alphanumeric", label: "Alphanumeric" },
                { value: "hex", label: "Hex" },
                { value: "numeric", label: "Numeric" },
              ]}
            />
          </label>
          <label className="field">
            <span>Custom alphabet</span>
            <input value={customAlphabet} onChange={(event) => setCustomAlphabet(event.target.value)} placeholder="Optional character set" />
          </label>
          <button type="button" className="primary-action" onClick={() => setNonce((current) => current + 1)}>
            <RotateCcw size={15} /> {t("common.regenerate")}
          </button>
        </div>
      </div>
      <Output result={result} />
    </div>
  );
}

/* =========================================================================
 * Password Generator (With Regenerate Button + Unbiased CSPRNG)
 * ========================================================================= */

export function PasswordTool() {
  const { t } = useI18n();
  const [length, setLength] = useState(24);
  const [count, setCount] = useState(1);
  const [sets, setSets] = useState({ lower: true, upper: true, digits: true, symbols: true });
  const [nonce, setNonce] = useState(0);
  const [customTest, setCustomTest] = useState("");

  const result = useMemo<Result<string>>(() => {
    const rows: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const next = password(length, sets);
      if (!next.ok) return next;
      rows.push(next.value);
    }
    return { ok: true, value: rows.join("\n") };
  }, [count, length, sets, nonce]);

  const sampleToAnalyze = customTest || (result.ok ? result.value.split("\n")[0] || "" : "");
  const analysis = useMemo(() => analyzePassword(sampleToAnalyze), [sampleToAnalyze]);
  const badgeClass =
    analysis.score === "Very Strong" || analysis.score === "Strong"
      ? "badge-success"
      : analysis.score === "Fair"
        ? "badge-warning"
        : "badge-danger";

  return (
    <div className="stacked-tool">
      <div className="tool-grid two">
        <div className="options-block">
          <div className="field-header">
            <span>{t("common.options")}</span>
          </div>
          <div className="options-container">
            <Stepper label={t("common.length")} value={length} onChange={setLength} min={4} max={256} />
            <Stepper label={t("common.count")} value={count} onChange={setCount} min={1} max={100} />
            <div className="checkbox-group">
              {(Object.keys(sets) as Array<keyof typeof sets>).map((key) => (
                <label key={key} className="checkbox-field">
                  <input type="checkbox" checked={sets[key]} onChange={(e) => setSets({ ...sets, [key]: e.target.checked })} />
                  <span>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
                </label>
              ))}
            </div>
            <button type="button" className="primary-action" onClick={() => setNonce((current) => current + 1)}>
              <RotateCcw size={15} /> {t("common.regenerate")}
            </button>
          </div>
        </div>
        <Output result={result} />
      </div>

      <div className="options-panel">
        <div className="field-header">
          <span>Strength & Entropy Analyzer (Local)</span>
        </div>
        <div className="options-row">
          <label className="field wide-field">
            <span>Test any password (leave blank to analyze generated password)</span>
            <input
              type="text"
              value={customTest}
              onChange={(e) => setCustomTest(e.target.value)}
              placeholder="Type a password to estimate entropy..."
            />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className={`status-pill ${badgeClass}`}>{analysis.score}</span>
            <span className="status-pill badge-neutral">{analysis.entropyBits} bits</span>
            <span className="status-pill badge-neutral">Pool: {analysis.poolSize}</span>
            <span className="status-pill badge-neutral">Offline Crack: {analysis.crackTimeOffline}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * SSH Key Generator (Non-blocking RSA + CSPRNG checkint + Full i18n)
 * ========================================================================= */

export function SshKeyTool() {
  const { t } = useI18n();
  const [algorithm, setAlgorithm] = useState<"ed25519" | "rsa">("ed25519");
  const [bits, setBits] = useState<number>(3072);
  const [comment, setComment] = useState<string>("dev@example.com");
  const [passphrase, setPassphrase] = useState<string>("");
  const [generating, setGenerating] = useState<boolean>(false);
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const result = await generateSshKeyPair({ algorithm, bits, comment, passphrase });
      if (result.ok) setKeys(result.value);
      else setError(result.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate keys.");
    } finally {
      setGenerating(false);
    }
  };

  const privFilename = algorithm === "ed25519" ? "id_ed25519" : "id_rsa";
  const pubFilename = algorithm === "ed25519" ? "id_ed25519.pub" : "id_rsa.pub";
  const sshKeygenCommand = [
    "ssh-keygen",
    "-t",
    algorithm,
    ...(algorithm === "rsa" ? ["-b", String(bits)] : []),
    "-C",
    shellQuote(comment),
    "-f",
    `~/.ssh/${privFilename}`,
    "-N",
    shellQuote(passphrase),
  ].join(" ");

  return (
    <div className="tool-grid two ssh-key-layout">
      <div className="options-block">
        <div className="field-header">
          <span>{t("common.configuration")}</span>
        </div>
        <div className="options-container">
          <label className="field">
            <span>{t("toolDetails.ssh.algorithm")}</span>
            <Segmented
              className="ant-control compact-segmented"
              block
              size="large"
              value={algorithm}
              onChange={(value) => setAlgorithm(value as "ed25519" | "rsa")}
              options={[
                { value: "ed25519", label: "Ed25519 (Recommended)" },
                { value: "rsa", label: "RSA" },
              ]}
            />
          </label>

          {algorithm === "rsa" && (
            <label className="field">
              <span>{t("toolDetails.ssh.keyLength")}</span>
              <Select
                className="ant-control"
                size="large"
                value={bits}
                onChange={setBits}
                options={[
                  { value: 2048, label: "2048 bits" },
                  { value: 3072, label: "3072 bits (Standard)" },
                  { value: 4096, label: "4096 bits (Secure)" },
                ]}
              />
            </label>
          )}

          <label className="field">
            <span>{t("toolDetails.ssh.comment")}</span>
            <input
              type="text"
              className="wide-input"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="e.g. user@example.com"
            />
          </label>

          <label className="field">
            <span>{t("toolDetails.ssh.passphrase")}</span>
            <input
              type="password"
              className="wide-input"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Leave empty for no passphrase"
            />
          </label>

          {algorithm === "ed25519" && passphrase && (
            <div className="notice" style={{ marginTop: "12px" }}>
              <strong>Notice</strong>
              <p>Passphrase encryption is currently supported for RSA keys. Ed25519 keys will be generated unencrypted.</p>
            </div>
          )}

          <button
            type="button"
            className="primary-action ssh-generate-action"
            onClick={handleGenerate}
            disabled={generating}
          >
            {generating ? t("toolDetails.ssh.generating") : t("toolDetails.ssh.generateButton")}
          </button>
        </div>
      </div>

      <div className="ssh-output-column">
        <div className="cli-hint">
          <div className="output-bar">
            <span>ssh-keygen</span>
            <CopyButton value={sshKeygenCommand} />
          </div>
          <pre>{sshKeygenCommand}</pre>
        </div>

        {error && (
          <div className="error" style={{ minHeight: "auto" }}>
            {error}
          </div>
        )}

        <div className="output-block" style={{ minHeight: "auto" }}>
          <div className="output-bar">
            <span>{t("toolDetails.ssh.publicKey")} ({pubFilename})</span>
            <div style={{ display: "flex", gap: "8px" }}>
              <CopyButton value={keys ? keys.publicKey : ""} />
              <button
                type="button"
                className="icon-button"
                onClick={() => keys && downloadFile(keys.publicKey, pubFilename)}
                disabled={!keys}
                title={t("common.download")}
              >
                <Download size={16} />
              </button>
            </div>
          </div>
          <pre style={{ minHeight: "80px", maxHeight: "160px", padding: "14px 20px" }}>
            {keys ? keys.publicKey : "Click Generate to generate public key."}
          </pre>
        </div>

        <div className="output-block" style={{ minHeight: "auto" }}>
          <div className="output-bar">
            <span>{t("toolDetails.ssh.privateKey")} ({privFilename})</span>
            <div style={{ display: "flex", gap: "8px" }}>
              <CopyButton value={keys ? keys.privateKey : ""} />
              <button
                type="button"
                className="icon-button"
                onClick={() => keys && downloadFile(keys.privateKey, privFilename)}
                disabled={!keys}
                title={t("common.download")}
              >
                <Download size={16} />
              </button>
            </div>
          </div>
          <pre style={{ minHeight: "260px", maxHeight: "400px", padding: "14px 20px" }}>
            {keys ? keys.privateKey : "Click Generate to generate private key."}
          </pre>
        </div>

        {keys && (
          <div className="privacy-strip" style={{ margin: "0" }}>
            <Check size={18} />
            <span>{t("toolDetails.ssh.localNotice")}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * Lorem Ipsum Generator
 * ========================================================================= */

export function LoremTool() {
  const { t } = useI18n();
  const [count, setCount] = useState(3);

  return (
    <div className="tool-grid two">
      <div className="options-block">
        <div className="field-header">
          <span>{t("common.options")}</span>
        </div>
        <div className="options-container">
          <Stepper label="Paragraphs" value={count} onChange={setCount} min={1} max={20} />
        </div>
      </div>
      <Output result={{ ok: true, value: loremIpsum(count) }} />
    </div>
  );
}
