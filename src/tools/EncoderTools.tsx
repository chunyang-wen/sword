import React, { useEffect, useMemo, useRef, useState } from "react";
import { Segmented, Select } from "antd";
import { Check, Download, FileUp, Lock, ShieldAlert, ShieldCheck, Unlock, Upload } from "lucide-react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { CopyButton, EncodeDecodeTool, Output, TextArea } from "../components/ToolChrome";
import {
  asciiToHex,
  backslashEscape,
  backslashUnescape,
  base64Decode,
  base64Encode,
  base64EncodeBytes,
  certificateInfo,
  hexToAscii,
  htmlEntityDecode,
  htmlEntityEncode,
  inspectJwt,
  parseCertificateHost,
  retrieveServerCertificate,
  signJwtHmac,
  urlDecode,
  urlEncode,
  verifyJwtHmac,
  type Result,
} from "../utils";
import {
  aesDecryptText,
  aesEncryptText,
  compressText,
  decompressText,
  type BinaryEncodingKind,
  type CompressionFormatKind,
} from "../utils-tools";

export function UrlCoderTool() {
  return (
    <EncodeDecodeTool
      toolId="url-coder"
      encode={urlEncode}
      decode={urlDecode}
      sample="https://example.com/search?q=dev utils"
    />
  );
}

export function HtmlEntitiesTool() {
  return (
    <EncodeDecodeTool
      toolId="html-entities"
      encode={htmlEntityEncode}
      decode={htmlEntityDecode}
      sample={'<button aria-label="Save & close">Save</button>'}
    />
  );
}

export function BackslashEscapeTool() {
  return (
    <EncodeDecodeTool
      toolId="backslash-escape"
      encode={backslashEscape}
      decode={backslashUnescape}
      sample={'line one\n"quoted" path: C:\\tmp'}
    />
  );
}

export function HexAsciiTool() {
  return (
    <EncodeDecodeTool
      toolId="hex-ascii"
      encode={asciiToHex}
      decode={hexToAscii}
      sample="DevUtils Web"
    />
  );
}

/* =========================================================================
 * Base64 Tool (Text + File Upload + Image Data-URI Preview)
 * ========================================================================= */

function detectBase64ImageSrc(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml|bmp|ico);base64,/i.test(trimmed)) {
    return trimmed;
  }
  const clean = trimmed.replace(/\s+/g, "");
  if (clean.startsWith("iVBORw0KGgo")) return `data:image/png;base64,${clean}`;
  if (clean.startsWith("/9j/")) return `data:image/jpeg;base64,${clean}`;
  if (clean.startsWith("R0lGOD")) return `data:image/gif;base64,${clean}`;
  if (clean.startsWith("UklGR")) return `data:image/webp;base64,${clean}`;
  return null;
}

export function Base64Tool() {
  const { t } = useI18n();
  const sample = "Hello, DevUtils";
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [altchars, setAltchars] = useState("");
  const [encodeInput, setEncodeInput] = useToolInput("base64-coder", sample);
  const [decodeInput, setDecodeInput] = useState(() => base64Encode(encodeInput));
  const [fileEncoded, setFileEncoded] = useState<{ name: string; dataUri: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const input = mode === "encode" ? encodeInput : decodeInput;
  const setInput = (val: string) => {
    setFileEncoded(null);
    if (mode === "encode") setEncodeInput(val);
    else setDecodeInput(val);
  };

  const result = useMemo(() => {
    if (mode === "encode") {
      if (fileEncoded) return { ok: true as const, value: fileEncoded.dataUri };
      return { ok: true as const, value: base64Encode(encodeInput, altchars) };
    }
    return base64Decode(decodeInput, altchars);
  }, [mode, encodeInput, decodeInput, altchars, fileEncoded]);

  const imagePreviewSrc = useMemo(() => {
    const candidate = mode === "decode" ? decodeInput : fileEncoded?.dataUri ?? "";
    return detectBase64ImageSrc(candidate);
  }, [mode, decodeInput, fileEncoded]);

  const handleModeChange = (newMode: "encode" | "decode") => {
    if (newMode === "decode") {
      setDecodeInput(fileEncoded ? fileEncoded.dataUri : base64Encode(encodeInput, altchars));
    } else {
      const decoded = base64Decode(decodeInput, altchars);
      if (decoded.ok) setEncodeInput(decoded.value);
    }
    setMode(newMode);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const b64 = base64EncodeBytes(bytes, altchars);
      const mime = file.type || "application/octet-stream";
      setFileEncoded({ name: file.name, dataUri: `data:${mime};base64,${b64}` });
      setMode("encode");
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal">
        <label className="field" style={{ maxWidth: 260 }}>
          <span>{t("toolDetails.base64.altchars")}</span>
          <input
            type="text"
            value={altchars}
            onChange={(e) => setAltchars(e.target.value.slice(0, 2))}
            placeholder="e.g. -_"
            maxLength={2}
          />
        </label>
        <input ref={fileRef} type="file" style={{ display: "none" }} onChange={handleFileUpload} />
        <button type="button" className="secondary-action" style={{ height: 44 }} onClick={() => fileRef.current?.click()}>
          <FileUp size={16} /> {t("toolDetails.base64.uploadFile")}
        </button>
        {fileEncoded && <em className="file-name-tag">{fileEncoded.name}</em>}
      </div>

      <div className="segmented wide">
        <button type="button" className={mode === "encode" ? "selected" : ""} onClick={() => handleModeChange("encode")}>
          {t("common.encode")}
        </button>
        <button type="button" className={mode === "decode" ? "selected" : ""} onClick={() => handleModeChange("decode")}>
          {t("common.decode")}
        </button>
      </div>

      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample={sample} />
        <div className="preview-stack">
          <Output result={result} />
          {imagePreviewSrc && (
            <div className="output-block">
              <div className="output-bar">
                <span>{t("toolDetails.base64.imagePreview")}</span>
                <a className="icon-button" href={imagePreviewSrc} download="decoded-image" title={t("common.download")}>
                  <Download size={16} />
                </a>
              </div>
              <div className="qr-image-display" style={{ minHeight: 220, padding: 16 }}>
                <img src={imagePreviewSrc} alt="Base64 decoded preview" style={{ maxWidth: "100%", maxHeight: 280, borderRadius: 6 }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * JWT Inspector, Verifier & HMAC Signer
 * ========================================================================= */

const JWT_SAMPLE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkRldiBVdGlscyIsImlhdCI6MTUxNjIzOTAyMn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

export function JwtTool() {
  const { t } = useI18n();
  const [mode, setMode] = useState<"inspect" | "sign">("inspect");
  const [token, setToken] = useToolInput("jwt-decoder", JWT_SAMPLE);
  const [secret, setSecret] = useState("your-256-bit-secret");
  const [verifyState, setVerifyState] = useState<Result<boolean> | null>(null);

  const [alg, setAlg] = useState<"HS256" | "HS384" | "HS512">("HS256");
  const [payloadText, setPayloadText] = useState(
    JSON.stringify({ sub: "1234567890", name: "DevUtils", iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 }, null, 2)
  );
  const [signedToken, setSignedToken] = useState<Result<string>>({ ok: true, value: "" });

  const inspected = useMemo(() => inspectJwt(token), [token]);

  useEffect(() => {
    setVerifyState(null);
  }, [token, secret]);

  const handleVerify = async () => {
    const res = await verifyJwtHmac(token, secret);
    setVerifyState(res);
  };

  const handleSign = async () => {
    const res = await signJwtHmac(payloadText, secret, alg);
    setSignedToken(res);
  };

  const statusBadge = inspected.ok
    ? {
        valid: { label: t("toolDetails.jwt.statusValid"), cls: "badge-success" },
        expired: { label: t("toolDetails.jwt.statusExpired"), cls: "badge-danger" },
        "not-yet-valid": { label: t("toolDetails.jwt.statusNotYetValid"), cls: "badge-warning" },
        "no-expiry": { label: t("toolDetails.jwt.statusNoExpiry"), cls: "badge-neutral" },
      }[inspected.value.timing.status]
    : null;

  return (
    <div className="stacked-tool">
      <div className="segmented wide">
        <button type="button" className={mode === "inspect" ? "selected" : ""} onClick={() => setMode("inspect")}>
          {t("toolDetails.jwt.modeInspect")}
        </button>
        <button type="button" className={mode === "sign" ? "selected" : ""} onClick={() => setMode("sign")}>
          {t("toolDetails.jwt.modeSign")}
        </button>
      </div>

      {mode === "inspect" ? (
        <>
          <div className="controls-panel horizontal">
            <label className="field wide-field">
              <span>{t("toolDetails.jwt.secretKey")}</span>
              <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Optional HMAC secret to verify signature" />
            </label>
            <button type="button" className="primary-action flush" onClick={handleVerify}>
              {t("toolDetails.jwt.verifySignature")}
            </button>
            {statusBadge && <span className={`status-pill ${statusBadge.cls}`}>{statusBadge.label}</span>}
            {verifyState && (
              verifyState.ok ? (
                <span className={`status-pill ${verifyState.value ? "badge-success" : "badge-danger"}`}>
                  {verifyState.value ? <Check size={14} /> : <ShieldAlert size={14} />}
                  {verifyState.value ? t("toolDetails.jwt.signatureValid") : t("toolDetails.jwt.signatureInvalid")}
                </span>
              ) : (
                <span className="status-pill badge-warning">{verifyState.error}</span>
              )
            )}
          </div>
          <div className="tool-grid two">
            <TextArea label={t("toolDetails.jwt.tokenInput")} value={token} setValue={setToken} sample={JWT_SAMPLE} />
            <Output
              result={
                inspected.ok
                  ? { ok: true, value: JSON.stringify(inspected.value, null, 2) }
                  : inspected
              }
            />
          </div>
        </>
      ) : (
        <>
          <div className="controls-panel horizontal">
            <label className="field" style={{ maxWidth: 160 }}>
              <span>{t("toolDetails.jwt.algorithm")}</span>
              <Select
                className="ant-control"
                size="large"
                value={alg}
                onChange={setAlg}
                options={[
                  { value: "HS256", label: "HS256" },
                  { value: "HS384", label: "HS384" },
                  { value: "HS512", label: "HS512" },
                ]}
              />
            </label>
            <label className="field wide-field">
              <span>{t("toolDetails.jwt.secretKey")}</span>
              <input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Enter HMAC secret" />
            </label>
            <button type="button" className="primary-action flush" onClick={handleSign}>
              <ShieldCheck size={16} /> {t("toolDetails.jwt.signToken")}
            </button>
          </div>
          <div className="tool-grid two">
            <TextArea label={t("toolDetails.jwt.payload")} value={payloadText} setValue={setPayloadText} />
            <Output label={t("toolDetails.jwt.tokenInput")} result={signedToken} />
          </div>
        </>
      )}
    </div>
  );
}

/* =========================================================================
 * QR Code Tool (Real Drag-and-Drop + Object URL Cleanup + Error Handling)
 * ========================================================================= */

export function QrTool() {
  const { t } = useI18n();
  const sample = "https://github.com/chunyang-wen/sword";
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [input, setInput] = useToolInput("qr-coder", sample);
  const [dataUrl, setDataUrl] = useState("");
  const [decoded, setDecoded] = useState<Result<string>>({ ok: true, value: "" });
  const [fileName, setFileName] = useState("");
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    let canceled = false;
    if (input) {
      QRCode.toDataURL(input, { margin: 1, width: 280 })
        .then((url) => {
          if (!canceled) setDataUrl(url);
        })
        .catch(() => {
          if (!canceled) setDataUrl("");
        });
    } else {
      setDataUrl("");
    }
    return () => {
      canceled = true;
    };
  }, [input]);

  async function decodeFile(file: File) {
    setFileName(file.name);
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) {
        setDecoded({ ok: false, error: t("toolDetails.qr.invalidImage") });
        return;
      }
      context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, canvas.width, canvas.height);
      const scanned = jsQR(data.data, data.width, data.height)?.data;
      setDecoded(scanned ? { ok: true, value: scanned } : { ok: false, error: t("toolDetails.qr.noQrFound") });
    } catch {
      setDecoded({ ok: false, error: t("toolDetails.qr.invalidImage") });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return (
    <>
      <div className="segmented wide qr-mode-toggle">
        <button type="button" className={mode === "encode" ? "selected" : ""} onClick={() => setMode("encode")}>
          {t("toolDetails.qr.modeGenerate")}
        </button>
        <button type="button" className={mode === "decode" ? "selected" : ""} onClick={() => setMode("decode")}>
          {t("toolDetails.qr.modeScan")}
        </button>
      </div>

      {mode === "encode" ? (
        <div className="tool-grid two">
          <TextArea
            label={t("toolDetails.qr.textToEncode")}
            value={input}
            setValue={setInput}
            placeholder={t("toolDetails.qr.textPlaceholder")}
            sample={sample}
          />
          <div className="output-block">
            <div className="output-bar">
              <span>{t("toolDetails.qr.qrOutput")}</span>
              {dataUrl && (
                <a className="icon-button" href={dataUrl} download="qr-code.png" title={t("toolDetails.qr.downloadTitle")}>
                  <Download size={16} />
                </a>
              )}
            </div>
            <div className="qr-image-display">
              {dataUrl ? (
                <img className="qr-preview-main" src={dataUrl} alt="Generated QR code" />
              ) : (
                <span className="qr-placeholder-text">{t("toolDetails.qr.enterTextForPreview")}</span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="tool-grid two">
          <div className="field">
            <div className="field-header">
              <span>{t("toolDetails.qr.uploadZoneTitle")}</span>
            </div>
            <div
              className={`qr-upload-zone ${dragActive ? "drag-active" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) decodeFile(dropped);
              }}
            >
              <input
                type="file"
                id="qr-file-input"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) decodeFile(file);
                  e.target.value = "";
                }}
                style={{ display: "none" }}
              />
              <label htmlFor="qr-file-input" className="qr-upload-label">
                <Upload size={38} className="upload-icon" />
                <strong>{t("toolDetails.qr.uploadZoneTitle")}</strong>
                <span>{t("toolDetails.qr.uploadZoneSubtitle")}</span>
                {fileName && <em className="file-name-tag">{fileName}</em>}
              </label>
            </div>
          </div>
          <Output result={decoded} />
        </div>
      )}
    </>
  );
}

/* =========================================================================
 * Certificate Decoder (Fixed OpenSSL URL parsing + Full i18n)
 * ========================================================================= */

export function CertificateTool() {
  const { t } = useI18n();
  const [target, setTarget] = useState("example.com");
  const [port, setPort] = useState("443");
  const [input, setInput] = useToolInput("certificate-decoder", "");
  const [retrieving, setRetrieving] = useState(false);
  const [retrieveResult, setRetrieveResult] = useState<Result<string>>({ ok: true, value: "" });
  const result = useMemo(() => certificateInfo(input), [input]);

  const parsedTarget = useMemo(() => parseCertificateHost(target, Number(port) || 443), [target, port]);
  const opensslCommand = `openssl s_client -connect ${parsedTarget.host}:${parsedTarget.port} -servername ${parsedTarget.host} -showcerts </dev/null 2>/dev/null | openssl x509 -outform PEM`;

  const handleRetrieve = async () => {
    setRetrieving(true);
    setRetrieveResult({ ok: true, value: "" });
    try {
      const next = await retrieveServerCertificate(target, parsedTarget.port);
      setRetrieveResult(next);
      if (next.ok) setInput(next.value);
    } catch (error) {
      setRetrieveResult({
        ok: false,
        error: error instanceof Error ? error.message : "Certificate retrieval failed.",
      });
    } finally {
      setRetrieving(false);
    }
  };

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal certificate-controls">
        <label className="field wide-field">
          <span>{t("toolDetails.cert.website")}</span>
          <input
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder="example.com or https://example.com"
          />
        </label>
        <label className="field certificate-port-field">
          <span>{t("toolDetails.cert.port")}</span>
          <input type="number" min={1} max={65535} value={port} onChange={(event) => setPort(event.target.value)} />
        </label>
        <button type="button" className="primary-action flush" onClick={handleRetrieve} disabled={retrieving}>
          {retrieving ? t("toolDetails.cert.retrieving") : t("toolDetails.cert.retrieve")}
        </button>
      </div>

      <div className="openssl-hint">
        <div className="output-bar">
          <span>OpenSSL</span>
          <CopyButton value={opensslCommand} />
        </div>
        <pre>{opensslCommand}</pre>
      </div>

      {!retrieveResult.ok && <div className="error compact-error">{retrieveResult.error}</div>}

      <div className="tool-grid two">
        <TextArea
          label={t("toolDetails.cert.pemLabel")}
          value={input}
          setValue={setInput}
          placeholder={t("toolDetails.cert.pemPlaceholder")}
          allowFile
        />
        <Output result={result} />
      </div>
    </div>
  );
}

/* =========================================================================
 * Gzip / Deflate Compressor & Decompressor (Native Web Streams)
 * ========================================================================= */

const GZIP_SAMPLE = '{"service":"devutils","status":"ok","items":["compress","decompress","gzip","deflate"]}';

export function GzipTool() {
  const { t } = useI18n();
  const [mode, setMode] = useState<"compress" | "decompress">("compress");
  const [format, setFormat] = useState<CompressionFormatKind>("gzip");
  const [encoding, setEncoding] = useState<BinaryEncodingKind>("base64");
  const [input, setInput] = useToolInput("gzip-coder", GZIP_SAMPLE);
  const [output, setOutput] = useState<Result<string>>({ ok: true, value: "" });
  const [stats, setStats] = useState<string>("");

  // Auto-switch to decompress if user transferred a Base64 gzip header (H4sI...)
  useEffect(() => {
    if (/^H4sI[A-Za-z0-9+/=_-]{8,}$/.test(input.trim())) {
      setMode("decompress");
      setFormat("gzip");
      setEncoding("base64");
    }
  }, [input]);

  useEffect(() => {
    let canceled = false;
    const run = async () => {
      if (!input.trim()) {
        if (!canceled) {
          setOutput({ ok: true, value: "" });
          setStats("");
        }
        return;
      }
      if (mode === "compress") {
        const res = await compressText(input, format, encoding);
        if (canceled) return;
        if (res.ok) {
          setOutput({ ok: true, value: res.value.encoded });
          setStats(`${res.value.originalBytes} B → ${res.value.compressedBytes} B (${res.value.ratio} saved)`);
        } else {
          setOutput(res);
          setStats("");
        }
      } else {
        const res = await decompressText(input, format, encoding);
        if (canceled) return;
        if (res.ok) {
          setOutput({ ok: true, value: res.value.text });
          setStats(`${res.value.compressedBytes} B → ${res.value.decompressedBytes} B`);
        } else {
          setOutput(res);
          setStats("");
        }
      }
    };
    run();
    return () => {
      canceled = true;
    };
  }, [input, mode, format, encoding]);

  return (
    <div className="stacked-tool">
      <div className="options-panel horizontal-wrap">
        <div className="option-item">
          <span className="option-label">Mode</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={mode}
            onChange={(val) => setMode(val as "compress" | "decompress")}
            options={[
              { value: "compress", label: t("toolDetails.gzip.compress") },
              { value: "decompress", label: t("toolDetails.gzip.decompress") },
            ]}
          />
        </div>
        <label className="field" style={{ flex: "0 1 180px" }}>
          <span>{t("toolDetails.gzip.algorithm")}</span>
          <Select
            className="ant-control"
            size="large"
            value={format}
            onChange={setFormat}
            options={[
              { value: "gzip", label: "Gzip" },
              { value: "deflate", label: "Deflate (zlib)" },
              { value: "deflate-raw", label: "Deflate Raw" },
            ]}
          />
        </label>
        <label className="field" style={{ flex: "0 1 160px" }}>
          <span>{t("toolDetails.gzip.encoding")}</span>
          <Select
            className="ant-control"
            size="large"
            value={encoding}
            onChange={setEncoding}
            options={[
              { value: "base64", label: "Base64" },
              { value: "hex", label: "Hex" },
            ]}
          />
        </label>
        {stats && (
          <span className="status-pill badge-success" style={{ alignSelf: "center" }}>
            {stats}
          </span>
        )}
      </div>

      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample={GZIP_SAMPLE} allowFile />
        <Output result={output} />
      </div>
    </div>
  );
}

/* =========================================================================
 * AES-256-GCM Local Encrypt / Decrypt (WebCrypto PBKDF2 + AES-GCM)
 * ========================================================================= */

export function AesCryptoTool() {
  const { t } = useI18n();
  const [mode, setMode] = useState<"encrypt" | "decrypt">("encrypt");
  const [passphrase, setPassphrase] = useState("");
  const [input, setInput] = useToolInput("aes-crypto", "Secret API token or sensitive note");
  const [result, setResult] = useState<Result<string>>({ ok: true, value: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (input.trim().startsWith("devutils-aes-v1:")) {
      setMode("decrypt");
    }
  }, [input]);

  const handleRun = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    try {
      const next =
        mode === "encrypt" ? await aesEncryptText(input, passphrase) : await aesDecryptText(input, passphrase);
      setResult(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stacked-tool">
      <div className="privacy-strip" style={{ margin: 0 }}>
        <Check size={18} />
        <span>{t("toolDetails.aes.localHint")}</span>
      </div>

      <form className="controls-panel horizontal" onSubmit={handleRun}>
        <div className="option-item" style={{ maxWidth: 260 }}>
          <span className="option-label">Mode</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={mode}
            onChange={(val) => {
              setMode(val as "encrypt" | "decrypt");
              setResult({ ok: true, value: "" });
            }}
            options={[
              { value: "encrypt", label: t("toolDetails.aes.encrypt") },
              { value: "decrypt", label: t("toolDetails.aes.decrypt") },
            ]}
          />
        </div>
        <label className="field wide-field">
          <span>{t("toolDetails.aes.passphrase")}</span>
          <input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder={t("toolDetails.aes.passphrasePlaceholder")}
          />
        </label>
        <button type="submit" className="primary-action flush" disabled={busy}>
          {mode === "encrypt" ? <Lock size={15} /> : <Unlock size={15} />}
          {busy ? t("common.loading") : mode === "encrypt" ? t("toolDetails.aes.runEncrypt") : t("toolDetails.aes.runDecrypt")}
        </button>
      </form>

      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} allowFile />
        <Output result={result} />
      </div>
    </div>
  );
}
