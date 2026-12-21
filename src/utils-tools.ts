import yaml from "js-yaml";
import JSON5 from "json5";
import { base64Encode, type Result } from "./utils";
import { shellQuote } from "./utils-extra";

/* =========================================================================
 * 1. Case & Identifier Converter
 * ========================================================================= */

export function splitIdentifierWords(input: string): string[] {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/[_\-./\\:]+/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
}

const cap = (w: string) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : "");

export interface CaseVariants {
  camelCase: string;
  PascalCase: string;
  snake_case: string;
  SCREAMING_SNAKE_CASE: string;
  "kebab-case": string;
  "COBOL-CASE": string;
  "Train-Case": string;
  "dot.case": string;
  "path/case": string;
  "Title Case": string;
  "Sentence case": string;
}

export function convertAllCases(input: string): CaseVariants {
  const convertLine = (line: string, fn: (words: string[]) => string) => {
    const words = splitIdentifierWords(line);
    return words.length ? fn(words) : "";
  };

  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const mapLines = (fn: (words: string[]) => string) => lines.map((line) => convertLine(line, fn)).join("\n");

  return {
    camelCase: mapLines((w) => w[0].toLowerCase() + w.slice(1).map(cap).join("")),
    PascalCase: mapLines((w) => w.map(cap).join("")),
    snake_case: mapLines((w) => w.map((x) => x.toLowerCase()).join("_")),
    SCREAMING_SNAKE_CASE: mapLines((w) => w.map((x) => x.toUpperCase()).join("_")),
    "kebab-case": mapLines((w) => w.map((x) => x.toLowerCase()).join("-")),
    "COBOL-CASE": mapLines((w) => w.map((x) => x.toUpperCase()).join("-")),
    "Train-Case": mapLines((w) => w.map(cap).join("-")),
    "dot.case": mapLines((w) => w.map((x) => x.toLowerCase()).join(".")),
    "path/case": mapLines((w) => w.map((x) => x.toLowerCase()).join("/")),
    "Title Case": mapLines((w) => w.map(cap).join(" ")),
    "Sentence case": mapLines((w) => cap(w[0]) + (w.length > 1 ? " " + w.slice(1).map((x) => x.toLowerCase()).join(" ") : "")),
  };
}

/* =========================================================================
 * 2. .env Converter & Secret Masker
 * ========================================================================= */

export interface EnvEntry {
  key: string;
  value: string;
  comment?: string;
}

export function parseEnv(input: string): Result<EnvEntry[]> {
  const entries: EnvEntry[] = [];
  const lines = input.replace(/\r\n?/g, "\n").split("\n");

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const withoutExport = trimmed.replace(/^export\s+/, "");
    const eqIndex = withoutExport.indexOf("=");
    if (eqIndex <= 0) {
      return { ok: false, error: `Line ${i + 1}: expected KEY=VALUE format.` };
    }

    const key = withoutExport.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) {
      return { ok: false, error: `Line ${i + 1}: invalid variable name "${key}".` };
    }

    let rawVal = withoutExport.slice(eqIndex + 1).trim();
    if (rawVal.startsWith('"') && rawVal.endsWith('"') && rawVal.length >= 2) {
      rawVal = rawVal
        .slice(1, -1)
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, "\r")
        .replace(/\\t/g, "\t")
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, "\\");
    } else if (rawVal.startsWith("'") && rawVal.endsWith("'") && rawVal.length >= 2) {
      rawVal = rawVal.slice(1, -1);
    } else {
      // Strip inline comment outside quotes
      const commentIdx = rawVal.search(/\s+#/);
      if (commentIdx !== -1) rawVal = rawVal.slice(0, commentIdx).trim();
    }

    entries.push({ key, value: rawVal });
  }

  return { ok: true, value: entries };
}

export type EnvExportFormat =
  | "json"
  | "shell"
  | "docker-flags"
  | "docker-compose"
  | "k8s-configmap"
  | "k8s-secret"
  | "masked";

export function formatEnvValue(value: string): string {
  if (/[\s#"'\\=\n\r\t]/.test(value) || value === "") {
    return `"${value
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "\\r")
      .replace(/\t/g, "\\t")
      .replace(/"/g, '\\"')}"`;
  }
  return value;
}

export function exportEnv(input: string, format: EnvExportFormat, resourceName = "app-config"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };

  if (format === "masked") {
    const lines = input.replace(/\r\n?/g, "\n").split("\n");
    const masked = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return line;
      const match = /^(\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_.-]*\s*=)(.*)$/.exec(line);
      if (!match) return line;
      const val = match[2].trim();
      if (!val) return `${match[1]}`;
      const unquoted =
        (val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))
          ? val.slice(1, -1)
          : val;
      const preview = unquoted.length > 6 ? `${unquoted.slice(0, 2)}••••${unquoted.slice(-2)}` : "••••••";
      return `${match[1]}${preview}`;
    });
    return { ok: true, value: masked.join("\n") };
  }

  const parsed = parseEnv(input);
  if (!parsed.ok) return parsed;
  const entries = parsed.value;
  const obj = Object.fromEntries(entries.map((e) => [e.key, e.value]));

  switch (format) {
    case "json":
      return { ok: true, value: JSON.stringify(obj, null, 2) };
    case "shell":
      return { ok: true, value: entries.map((e) => `export ${e.key}=${shellQuote(e.value)}`).join("\n") };
    case "docker-flags":
      return { ok: true, value: entries.map((e) => `-e ${shellQuote(`${e.key}=${e.value}`)}`).join(" \\\n  ") };
    case "docker-compose":
      return { ok: true, value: yaml.dump({ environment: obj }, { noRefs: true }) };
    case "k8s-configmap":
      return {
        ok: true,
        value: yaml.dump(
          {
            apiVersion: "v1",
            kind: "ConfigMap",
            metadata: { name: resourceName || "app-config" },
            data: obj,
          },
          { noRefs: true }
        ),
      };
    case "k8s-secret":
      return {
        ok: true,
        value: yaml.dump(
          {
            apiVersion: "v1",
            kind: "Secret",
            metadata: { name: resourceName || "app-secret" },
            type: "Opaque",
            data: Object.fromEntries(entries.map((e) => [e.key, base64Encode(e.value)])),
          },
          { noRefs: true }
        ),
      };
  }
}

export function jsonToEnv(input: string): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const parsed = JSON5.parse(input);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "JSON must be a flat key-value object." };
    }
    const lines = Object.entries(parsed as Record<string, unknown>).map(([k, v]) => {
      const strVal = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
      return `${k}=${formatEnvValue(strVal)}`;
    });
    return { ok: true, value: lines.join("\n") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

/* =========================================================================
 * 3. Byte Size & Network Transfer Time Calculator
 * ========================================================================= */

export type ByteUnit = "b" | "B" | "KB" | "KiB" | "MB" | "MiB" | "GB" | "GiB" | "TB" | "TiB" | "PB" | "PiB";

const BYTE_UNIT_FACTORS: Record<ByteUnit, number> = {
  b: 1 / 8,
  B: 1,
  KB: 1e3,
  KiB: 1024,
  MB: 1e6,
  MiB: 1024 ** 2,
  GB: 1e9,
  GiB: 1024 ** 3,
  TB: 1e12,
  TiB: 1024 ** 4,
  PB: 1e15,
  PiB: 1024 ** 5,
};

export const byteUnits = Object.keys(BYTE_UNIT_FACTORS) as ByteUnit[];

function formatDuration(seconds: number): string {
  if (seconds < 0.001) return "< 1 ms";
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `${seconds.toFixed(2)} s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins < 60) return `${mins}m ${secs}s`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) return `${hours}h ${remMins}m ${secs}s`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h ${remMins}m`;
}

export interface ByteConversionResult {
  bytes: number;
  si: Record<string, string>;
  iec: Record<string, string>;
  bits: string;
  transfers: Array<{ speed: string; time: string }>;
}

export function convertByteSize(value: string, fromUnit: ByteUnit): Result<ByteConversionResult> {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return { ok: false, error: "Enter a non-negative numeric value." };
  }
  const bytes = num * BYTE_UNIT_FACTORS[fromUnit];
  const fmt = (n: number) => (n === 0 ? "0" : Number(n.toPrecision(10)).toString());

  const speeds: Array<[string, number]> = [
    ["10 Mbps (Fast Ethernet)", 10e6],
    ["100 Mbps (Broadband)", 100e6],
    ["500 Mbps (Fiber)", 500e6],
    ["1 Gbps (Gigabit)", 1e9],
    ["10 Gbps (Datacenter)", 10e9],
    ["100 Gbps (Backbone)", 100e9],
  ];

  return {
    ok: true,
    value: {
      bytes,
      bits: fmt(bytes * 8),
      si: {
        B: fmt(bytes),
        KB: fmt(bytes / 1e3),
        MB: fmt(bytes / 1e6),
        GB: fmt(bytes / 1e9),
        TB: fmt(bytes / 1e12),
        PB: fmt(bytes / 1e15),
      },
      iec: {
        B: fmt(bytes),
        KiB: fmt(bytes / 1024),
        MiB: fmt(bytes / 1024 ** 2),
        GiB: fmt(bytes / 1024 ** 3),
        TiB: fmt(bytes / 1024 ** 4),
        PiB: fmt(bytes / 1024 ** 5),
      },
      transfers: speeds.map(([speed, bps]) => ({
        speed,
        time: formatDuration((bytes * 8) / bps),
      })),
    },
  };
}

/* =========================================================================
 * 4. JSON <-> XML Converter
 * ========================================================================= */

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function safeXmlTag(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9_.-]/g, "_");
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `item_${cleaned}`;
}

function serializeToXml(value: unknown, tagName: string, depth: number): string {
  const pad = "  ".repeat(depth);
  const tag = safeXmlTag(tagName);

  if (value === null || value === undefined) {
    return `${pad}<${tag} />`;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeToXml(item, tag, depth)).join("\n");
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    const attrs: string[] = [];
    const children: string[] = [];
    let textContent: string | null = null;

    for (const [k, v] of entries) {
      if (k.startsWith("@")) {
        attrs.push(`${safeXmlTag(k.slice(1))}="${escapeXmlText(String(v ?? ""))}"`);
      } else if (k === "#text") {
        textContent = escapeXmlText(String(v ?? ""));
      } else {
        children.push(serializeToXml(v, k, depth + 1));
      }
    }

    const attrStr = attrs.length ? ` ${attrs.join(" ")}` : "";
    if (!children.length && textContent === null) {
      return `${pad}<${tag}${attrStr} />`;
    }
    if (!children.length) {
      return `${pad}<${tag}${attrStr}>${textContent}</${tag}>`;
    }
    return `${pad}<${tag}${attrStr}>\n${children.join("\n")}\n${pad}</${tag}>`;
  }

  return `${pad}<${tag}>${escapeXmlText(String(value))}</${tag}>`;
}

export function jsonToXml(input: string, rootName = "root"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const parsed = JSON5.parse(input);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const keys = Object.keys(parsed as Record<string, unknown>);
      if (keys.length === 1) {
        return {
          ok: true,
          value: `<?xml version="1.0" encoding="UTF-8"?>\n${serializeToXml((parsed as Record<string, unknown>)[keys[0]], keys[0], 0)}`,
        };
      }
    }
    const body = Array.isArray(parsed)
      ? `<${safeXmlTag(rootName)}>\n${serializeToXml(parsed, "item", 1)}\n</${safeXmlTag(rootName)}>`
      : serializeToXml(parsed, rootName, 0);
    return { ok: true, value: `<?xml version="1.0" encoding="UTF-8"?>\n${body}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

function xmlElementToJson(el: Element): unknown {
  const obj: Record<string, unknown> = {};
  for (const attr of Array.from(el.attributes)) {
    obj[`@${attr.name}`] = attr.value;
  }

  const childElements = Array.from(el.children);
  const textContent = Array.from(el.childNodes)
    .filter((n) => n.nodeType === 3 || n.nodeType === 4)
    .map((n) => n.nodeValue ?? "")
    .join("")
    .trim();

  if (childElements.length === 0) {
    if (Object.keys(obj).length === 0) {
      if (textContent === "true") return true;
      if (textContent === "false") return false;
      if (textContent !== "" && /^-?\d+(\.\d+)?$/.test(textContent)) return Number(textContent);
      return textContent;
    }
    if (textContent) obj["#text"] = textContent;
    return obj;
  }

  for (const child of childElements) {
    const key = child.tagName;
    const val = xmlElementToJson(child);
    if (key in obj) {
      if (Array.isArray(obj[key])) (obj[key] as unknown[]).push(val);
      else obj[key] = [obj[key], val];
    } else {
      obj[key] = val;
    }
  }
  if (textContent) obj["#text"] = textContent;
  return obj;
}

export function xmlToJson(input: string): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  const parser = new DOMParser();
  const doc = parser.parseFromString(input, "application/xml");
  if (doc.querySelector("parsererror")) {
    return { ok: false, error: "Invalid XML document." };
  }
  const root = doc.documentElement;
  return {
    ok: true,
    value: JSON.stringify({ [root.tagName]: xmlElementToJson(root) }, null, 2),
  };
}

/* =========================================================================
 * 5. Gzip / Deflate Compression (Native Web Streams)
 * ========================================================================= */

export type CompressionFormatKind = "gzip" | "deflate" | "deflate-raw";
export type BinaryEncodingKind = "base64" | "hex";

function encodeBinary(bytes: Uint8Array, encoding: BinaryEncodingKind): string {
  if (encoding === "hex") {
    return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeBinary(input: string, encoding: BinaryEncodingKind): Result<Uint8Array> {
  const clean = input.trim().replace(/\s+/g, "");
  if (!clean) return { ok: true, value: new Uint8Array() };
  if (encoding === "hex") {
    const compact = clean.replace(/(?:0x|\\x)/gi, "").replace(/[:,_-]/g, "");
    if (compact.length % 2 !== 0 || /[^\da-f]/i.test(compact)) {
      return { ok: false, error: "Enter valid even-length hexadecimal bytes." };
    }
    return { ok: true, value: new Uint8Array(compact.match(/../g)!.map((pair) => Number.parseInt(pair, 16))) };
  }
  try {
    let b64 = clean.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return { ok: true, value: out };
  } catch {
    return { ok: false, error: "Invalid Base64 compressed payload." };
  }
}

async function readStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function compressText(
  input: string,
  format: CompressionFormatKind = "gzip",
  encoding: BinaryEncodingKind = "base64"
): Promise<Result<{ encoded: string; originalBytes: number; compressedBytes: number; ratio: string }>> {
  if (typeof CompressionStream === "undefined") {
    return { ok: false, error: "CompressionStream API is not supported in this browser." };
  }
  try {
    const raw = new TextEncoder().encode(input);
    const cs = new CompressionStream(format);
    const writer = cs.writable.getWriter();
    writer.write(raw);
    writer.close();
    const compressed = await readStreamBytes(cs.readable);
    const saved = raw.byteLength ? ((1 - compressed.byteLength / raw.byteLength) * 100).toFixed(1) : "0.0";
    return {
      ok: true,
      value: {
        encoded: encodeBinary(compressed, encoding),
        originalBytes: raw.byteLength,
        compressedBytes: compressed.byteLength,
        ratio: `${saved}%`,
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Compression failed." };
  }
}

export async function decompressText(
  input: string,
  format: CompressionFormatKind = "gzip",
  encoding: BinaryEncodingKind = "base64"
): Promise<Result<{ text: string; compressedBytes: number; decompressedBytes: number }>> {
  if (typeof DecompressionStream === "undefined") {
    return { ok: false, error: "DecompressionStream API is not supported in this browser." };
  }
  const decoded = decodeBinary(input, encoding);
  if (!decoded.ok) return decoded;
  if (!decoded.value.byteLength) {
    return { ok: true, value: { text: "", compressedBytes: 0, decompressedBytes: 0 } };
  }
  try {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    const buf = new Uint8Array(decoded.value.byteLength);
    buf.set(decoded.value);
    const readPromise = readStreamBytes(ds.readable);
    await writer.write(buf);
    await writer.close();
    const plain = await readPromise;
    return {
      ok: true,
      value: {
        text: new TextDecoder("utf-8").decode(plain),
        compressedBytes: decoded.value.byteLength,
        decompressedBytes: plain.byteLength,
      },
    };
  } catch {
    return { ok: false, error: `Unable to decompress data as ${format}. Check format and encoding.` };
  }
}

/* =========================================================================
 * 6. AES-256-GCM Local Encrypt / Decrypt (PBKDF2-SHA256 + AES-GCM)
 * ========================================================================= */

const AES_PREFIX = "devutils-aes-v1:";
const PBKDF2_ITERATIONS = 100_000;

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: saltCopy, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function aesEncryptText(plaintext: string, passphrase: string): Promise<Result<string>> {
  if (!passphrase) return { ok: false, error: "Enter a passphrase to encrypt." };
  try {
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(salt);
    crypto.getRandomValues(iv);

    const key = await deriveAesKey(passphrase, salt);
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext));
    const cipherBytes = new Uint8Array(cipherBuf);

    const bundle = new Uint8Array(salt.length + iv.length + cipherBytes.length);
    bundle.set(salt, 0);
    bundle.set(iv, salt.length);
    bundle.set(cipherBytes, salt.length + iv.length);

    return { ok: true, value: `${AES_PREFIX}${encodeBinary(bundle, "base64")}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Encryption failed." };
  }
}

export async function aesDecryptText(token: string, passphrase: string): Promise<Result<string>> {
  if (!passphrase) return { ok: false, error: "Enter the passphrase to decrypt." };
  const trimmed = token.trim();
  if (!trimmed) return { ok: true, value: "" };

  const rawB64 = trimmed.startsWith(AES_PREFIX) ? trimmed.slice(AES_PREFIX.length) : trimmed;
  const decoded = decodeBinary(rawB64, "base64");
  if (!decoded.ok) return { ok: false, error: "Invalid encrypted payload." };

  const bundle = decoded.value;
  if (bundle.byteLength < 16 + 12 + 16) {
    return { ok: false, error: "Encrypted token is too short or malformed." };
  }

  try {
    const salt = bundle.subarray(0, 16);
    const iv = new Uint8Array(bundle.subarray(16, 28));
    const ciphertext = new Uint8Array(bundle.subarray(28));
    const key = await deriveAesKey(passphrase, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return { ok: true, value: new TextDecoder("utf-8").decode(plainBuf) };
  } catch {
    return { ok: false, error: "Decryption failed. Check your passphrase or encrypted token." };
  }
}

/* =========================================================================
 * 7. Docker run <-> compose.yaml Converter
 * ========================================================================= */

function tokenizeDockerRun(input: string): string[] {
  const normalized = input.replace(/\\\r?\n/g, " ").trim();
  const tokens: string[] = [];
  let cur = "";
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else cur += ch;
    } else if (quote === '"') {
      if (ch === "\\" && i + 1 < normalized.length) cur += normalized[++i];
      else if (ch === '"') quote = null;
      else cur += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === "\\" && i + 1 < normalized.length) {
      cur += normalized[++i];
    } else if (/\s/.test(ch)) {
      if (cur) {
        tokens.push(cur);
        cur = "";
      }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur);
  return tokens;
}

export function dockerRunToCompose(input: string): Result<string> {
  const tokens = tokenizeDockerRun(input);
  if (!tokens.length) return { ok: true, value: "" };

  let i = 0;
  if (tokens[i] === "docker") i += 1;
  if (tokens[i] === "container") i += 1;
  if (tokens[i] === "run") i += 1;
  else return { ok: false, error: 'Command must start with "docker run ...".' };

  const service: Record<string, unknown> = {};
  const ports: string[] = [];
  const env: string[] = [];
  const volumes: string[] = [];
  const labels: string[] = [];
  const networks: string[] = [];
  const extraHosts: string[] = [];
  let serviceName = "";
  let image = "";
  const commandArgs: string[] = [];

  const readOptVal = (tok: string): [string, string] => {
    const eq = tok.indexOf("=");
    if (eq !== -1) return [tok.slice(0, eq), tok.slice(eq + 1)];
    return [tok, tokens[++i] ?? ""];
  };

  for (; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (image) {
      commandArgs.push(tok);
      continue;
    }

    if (tok === "-d" || tok === "--detach" || tok === "--rm") {
      continue;
    } else if (tok === "-it" || tok === "-ti") {
      service.stdin_open = true;
      service.tty = true;
    } else if (tok === "-i" || tok === "--interactive") {
      service.stdin_open = true;
    } else if (tok === "-t" || tok === "--tty") {
      service.tty = true;
    } else if (tok === "--privileged") {
      service.privileged = true;
    } else if (tok === "--read-only") {
      service.read_only = true;
    } else if (tok === "--name" || tok.startsWith("--name=")) {
      const [, v] = readOptVal(tok);
      service.container_name = v;
      serviceName = v;
    } else if (tok === "-p" || tok === "--publish" || tok.startsWith("--publish=")) {
      const [, v] = readOptVal(tok);
      ports.push(v);
    } else if (tok === "-e" || tok === "--env" || tok.startsWith("--env=")) {
      const [, v] = readOptVal(tok);
      env.push(v);
    } else if (tok === "--env-file" || tok.startsWith("--env-file=")) {
      const [, v] = readOptVal(tok);
      service.env_file = [...((service.env_file as string[]) ?? []), v];
    } else if (tok === "-v" || tok === "--volume" || tok.startsWith("--volume=")) {
      const [, v] = readOptVal(tok);
      volumes.push(v);
    } else if (tok === "--restart" || tok.startsWith("--restart=")) {
      const [, v] = readOptVal(tok);
      service.restart = v;
    } else if (tok === "-w" || tok === "--workdir" || tok.startsWith("--workdir=")) {
      const [, v] = readOptVal(tok);
      service.working_dir = v;
    } else if (tok === "-u" || tok === "--user" || tok.startsWith("--user=")) {
      const [, v] = readOptVal(tok);
      service.user = v;
    } else if (tok === "-h" || tok === "--hostname" || tok.startsWith("--hostname=")) {
      const [, v] = readOptVal(tok);
      service.hostname = v;
    } else if (tok === "--network" || tok === "--net" || tok.startsWith("--network=")) {
      const [, v] = readOptVal(tok);
      networks.push(v);
    } else if (tok === "-l" || tok === "--label" || tok.startsWith("--label=")) {
      const [, v] = readOptVal(tok);
      labels.push(v);
    } else if (tok === "--add-host" || tok.startsWith("--add-host=")) {
      const [, v] = readOptVal(tok);
      extraHosts.push(v);
    } else if (tok === "--entrypoint" || tok.startsWith("--entrypoint=")) {
      const [, v] = readOptVal(tok);
      service.entrypoint = v;
    } else if (tok === "-m" || tok === "--memory" || tok.startsWith("--memory=")) {
      const [, v] = readOptVal(tok);
      service.mem_limit = v;
    } else if (tok === "--cpus" || tok.startsWith("--cpus=")) {
      const [, v] = readOptVal(tok);
      service.cpus = Number(v) || v;
    } else if (!tok.startsWith("-")) {
      image = tok;
    }
  }

  if (!image) return { ok: false, error: "Could not find a Docker image in the command." };

  const ordered: Record<string, unknown> = { image, ...service };
  if (ports.length) ordered.ports = ports;
  if (env.length) ordered.environment = env;
  if (volumes.length) ordered.volumes = volumes;
  if (labels.length) ordered.labels = labels;
  if (networks.length) ordered.networks = networks;
  if (extraHosts.length) ordered.extra_hosts = extraHosts;
  if (commandArgs.length) ordered.command = commandArgs.join(" ");

  const inferredName = (serviceName || image.split("/").pop()?.split(":")[0] || "app").replace(/[^a-zA-Z0-9_-]/g, "_");
  const composeObj: Record<string, unknown> = {
    services: {
      [inferredName]: ordered,
    },
  };
  if (networks.length) {
    composeObj.networks = Object.fromEntries(networks.map((n) => [n, { external: true }]));
  }

  return { ok: true, value: yaml.dump(composeObj, { noRefs: true, lineWidth: 120 }) };
}

export function composeToDockerRun(input: string): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const parsed = yaml.load(input) as { services?: Record<string, Record<string, unknown>> } | null;
    if (!parsed || typeof parsed !== "object" || !parsed.services) {
      return { ok: false, error: "YAML must contain a top-level 'services' map." };
    }

    const commands: string[] = [];
    for (const [svcName, svc] of Object.entries(parsed.services)) {
      if (!svc || typeof svc !== "object" || !svc.image) continue;
      const args = ["docker run -d"];
      args.push(`--name ${shellQuote(String(svc.container_name || svcName))}`);
      if (svc.restart) args.push(`--restart ${shellQuote(String(svc.restart))}`);
      if (svc.working_dir) args.push(`-w ${shellQuote(String(svc.working_dir))}`);
      if (svc.user) args.push(`-u ${shellQuote(String(svc.user))}`);
      if (svc.hostname) args.push(`-h ${shellQuote(String(svc.hostname))}`);
      if (svc.privileged) args.push("--privileged");
      if (svc.read_only) args.push("--read-only");
      if (svc.stdin_open) args.push("-i");
      if (svc.tty) args.push("-t");
      if (svc.mem_limit) args.push(`-m ${shellQuote(String(svc.mem_limit))}`);
      if (svc.cpus) args.push(`--cpus ${shellQuote(String(svc.cpus))}`);
      if (svc.entrypoint) args.push(`--entrypoint ${shellQuote(Array.isArray(svc.entrypoint) ? svc.entrypoint.join(" ") : String(svc.entrypoint))}`);

      if (Array.isArray(svc.ports)) {
        for (const p of svc.ports) args.push(`-p ${shellQuote(String(p))}`);
      }
      if (Array.isArray(svc.environment)) {
        for (const e of svc.environment) args.push(`-e ${shellQuote(String(e))}`);
      } else if (svc.environment && typeof svc.environment === "object") {
        for (const [k, v] of Object.entries(svc.environment as Record<string, unknown>)) {
          args.push(`-e ${shellQuote(`${k}=${v ?? ""}`)}`);
        }
      }
      if (Array.isArray(svc.volumes)) {
        for (const v of svc.volumes) args.push(`-v ${shellQuote(String(v))}`);
      }
      if (Array.isArray(svc.networks)) {
        for (const n of svc.networks) args.push(`--network ${shellQuote(String(n))}`);
      }
      args.push(String(svc.image));
      if (svc.command) {
        args.push(Array.isArray(svc.command) ? svc.command.join(" ") : String(svc.command));
      }
      commands.push(args.join(" \\\n  "));
    }

    if (!commands.length) return { ok: false, error: "No services with an 'image' field were found." };
    return { ok: true, value: commands.join("\n\n") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid Compose YAML." };
  }
}

/* =========================================================================
 * 8. SVG Optimizer, CSS Data URI & React JSX Converter
 * ========================================================================= */

export interface SvgResult {
  optimized: string;
  dataUri: string;
  cssBackground: string;
  jsx: string;
  originalBytes: number;
  optimizedBytes: number;
  savedPercent: string;
}

const SVG_ATTR_TO_JSX: Record<string, string> = {
  class: "className",
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-dasharray": "strokeDasharray",
  "stroke-dashoffset": "strokeDashoffset",
  "stroke-miterlimit": "strokeMiterlimit",
  "stroke-opacity": "strokeOpacity",
  "fill-rule": "fillRule",
  "fill-opacity": "fillOpacity",
  "clip-rule": "clipRule",
  "clip-path": "clipPath",
  "stop-color": "stopColor",
  "stop-opacity": "stopOpacity",
  "font-family": "fontFamily",
  "font-size": "fontSize",
  "font-weight": "fontWeight",
  "text-anchor": "textAnchor",
  "xlink:href": "xlinkHref",
  "xmlns:xlink": "xmlnsXlink",
  "xml:space": "xmlSpace",
};

export function processSvg(input: string, componentName = "Icon"): Result<SvgResult> {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      ok: true,
      value: {
        optimized: "",
        dataUri: "",
        cssBackground: "",
        jsx: "",
        originalBytes: 0,
        optimizedBytes: 0,
        savedPercent: "0.0%",
      },
    };
  }
  if (!/<svg[\s>]/i.test(trimmed)) {
    return { ok: false, error: "Input must contain an <svg> root element." };
  }

  const encoder = new TextEncoder();
  const originalBytes = encoder.encode(trimmed).byteLength;

  // Strip XML declarations, comments, metadata, editor attributes, and collapse whitespace safely
  const optimized = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, "")
    .replace(/<title[\s\S]*?<\/title>/gi, "")
    .replace(/<desc[\s\S]*?<\/desc>/gi, "")
    .replace(/\s+(?:xmlns:(?:sketch|inkscape|sodipodi|dc|cc|rdf)|(?:sketch|inkscape|sodipodi):[a-z-]+)="[^"]*"/gi, "")
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><")
    .trim();

  const optimizedBytes = encoder.encode(optimized).byteLength;
  const savedPercent = originalBytes ? `${((1 - optimizedBytes / originalBytes) * 100).toFixed(1)}%` : "0.0%";

  const encodedForUri = encodeURIComponent(optimized)
    .replace(/'/g, "%27")
    .replace(/"/g, "%22");
  const dataUri = `data:image/svg+xml,${encodedForUri}`;
  const cssBackground = `background-image: url("${dataUri}");`;

  let jsxBody = optimized.replace(/\b([a-z]+(?:[-:][a-z]+)+)=/gi, (full, attr: string) => {
    const lower = attr.toLowerCase();
    if (lower in SVG_ATTR_TO_JSX) return `${SVG_ATTR_TO_JSX[lower]}=`;
    if (lower.startsWith("data-") || lower.startsWith("aria-")) return full;
    const camel = lower.replace(/[-:]([a-z])/g, (_, ch: string) => ch.toUpperCase());
    return `${camel}=`;
  });
  jsxBody = jsxBody.replace(/\bclass=/g, "className=");
  jsxBody = jsxBody.replace(/<svg\b([^>]*)>/i, "<svg$1 {...props}>");

  const safeName = (componentName.replace(/[^A-Za-z0-9_]/g, "") || "Icon").replace(/^(\d)/, "_$1");
  const jsx = `import type { SVGProps } from "react";\n\nexport function ${safeName}(props: SVGProps<SVGSVGElement>) {\n  return (\n    ${jsxBody}\n  );\n}`;

  return {
    ok: true,
    value: {
      optimized,
      dataUri,
      cssBackground,
      jsx,
      originalBytes,
      optimizedBytes,
      savedPercent,
    },
  };
}
