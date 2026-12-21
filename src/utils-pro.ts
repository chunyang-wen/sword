import JSON5 from "json5";
import {
  base64Decode,
  base64Encode,
  digests,
  formatJson,
  hexToAscii,
  asciiToHex,
  htmlEntityDecode,
  htmlEntityEncode,
  jsonToYaml,
  urlDecode,
  urlEncode,
  yamlToJson,
  type Result,
} from "./utils";
import { queryJsonPath } from "./utils-extra";
import { compressText, decompressText } from "./utils-tools";

/* =========================================================================
 * 1. JSON <-> TOML Converter (Zero-dependency local parser & serializer)
 * ========================================================================= */

function parseTomlValue(raw: string): unknown {
  const s = raw.trim();
  if (s === "true") return true;
  if (s === "false") return false;

  // Strings
  if (s.startsWith('"""') && s.endsWith('"""') && s.length >= 6) {
    return s.slice(3, -3).replace(/^\r?\n/, "");
  }
  if (s.startsWith("'''") && s.endsWith("'''") && s.length >= 6) {
    return s.slice(3, -3).replace(/^\r?\n/, "");
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return JSON.parse(s);
  }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1);
  }

  // Inline array
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitTomlTopLevel(inner, ",").filter(Boolean).map(parseTomlValue);
  }

  // Inline table
  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1).trim();
    const obj: Record<string, unknown> = {};
    if (!inner) return obj;
    for (const pair of splitTomlTopLevel(inner, ",")) {
      if (!pair.trim()) continue;
      const eq = findUnquotedChar(pair, "=");
      if (eq === -1) throw new Error(`Invalid inline table entry: ${pair}`);
      const k = unquoteTomlKey(pair.slice(0, eq).trim());
      obj[k] = parseTomlValue(pair.slice(eq + 1));
    }
    return obj;
  }

  // Hex / Oct / Bin integers
  const cleanNum = s.replace(/_/g, "");
  if (/^0x[0-9a-f]+$/i.test(cleanNum)) return Number.parseInt(cleanNum.slice(2), 16);
  if (/^0o[0-7]+$/i.test(cleanNum)) return Number.parseInt(cleanNum.slice(2), 8);
  if (/^0b[01]+$/i.test(cleanNum)) return Number.parseInt(cleanNum.slice(2), 2);
  if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(cleanNum)) return Number(cleanNum);

  // ISO dates / times stay strings
  if (/^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{2}:\d{2}:\d{2}/.test(s)) return s;

  throw new Error(`Unsupported TOML value: ${s}`);
}

function findUnquotedChar(str: string, target: string): number {
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      if (ch === "\\" && quote === '"') i += 1;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "[" || ch === "{") {
      depth += 1;
    } else if (ch === "]" || ch === "}") {
      depth = Math.max(0, depth - 1);
    } else if (ch === target && depth === 0) {
      return i;
    }
  }
  return -1;
}

function splitTomlTopLevel(str: string, delimiter: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      cur += ch;
      if (ch === "\\" && quote === '"' && i + 1 < str.length) {
        cur += str[++i];
      } else if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === "[" || ch === "{") {
      depth += 1;
      cur += ch;
    } else if (ch === "]" || ch === "}") {
      depth = Math.max(0, depth - 1);
      cur += ch;
    } else if (ch === delimiter && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function stripTomlComment(line: string): string {
  const idx = findUnquotedChar(line, "#");
  return idx === -1 ? line.trim() : line.slice(0, idx).trim();
}

function unquoteTomlKey(key: string): string {
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    return key.slice(1, -1);
  }
  return key;
}

function splitKeyPath(pathStr: string): string[] {
  return splitTomlTopLevel(pathStr, ".").map(unquoteTomlKey);
}

export function tomlToJson(input: string): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const root: Record<string, unknown> = {};
    let currentTarget: Record<string, unknown> = root;
    const rawLines = input.replace(/\r\n?/g, "\n").split("\n");

    for (let i = 0; i < rawLines.length; i += 1) {
      let line = stripTomlComment(rawLines[i]);
      if (!line) continue;

      // Handle multi-line arrays by joining lines until brackets balance
      const eqPos = findUnquotedChar(line, "=");
      if (eqPos !== -1) {
        let rhs = line.slice(eqPos + 1).trim();
        let bracketBalance = 0;
        const countBrackets = (str: string) => {
          let q: string | null = null;
          for (let j = 0; j < str.length; j += 1) {
            const c = str[j];
            if (q) {
              if (c === "\\" && q === '"') j += 1;
              else if (c === q) q = null;
            } else if (c === '"' || c === "'") q = c;
            else if (c === "[") bracketBalance += 1;
            else if (c === "]") bracketBalance -= 1;
          }
        };
        countBrackets(rhs);
        while (bracketBalance > 0 && i + 1 < rawLines.length) {
          i += 1;
          const nextPart = stripTomlComment(rawLines[i]);
          if (nextPart) {
            rhs += ` ${nextPart}`;
            countBrackets(nextPart);
          }
        }
        const keySegments = splitKeyPath(line.slice(0, eqPos).trim());
        let cursor = currentTarget;
        for (let k = 0; k < keySegments.length - 1; k += 1) {
          const seg = keySegments[k];
          if (!(seg in cursor) || typeof cursor[seg] !== "object" || cursor[seg] === null) {
            cursor[seg] = {};
          }
          cursor = cursor[seg] as Record<string, unknown>;
        }
        cursor[keySegments[keySegments.length - 1]] = parseTomlValue(rhs);
        continue;
      }

      // Array of tables: [[section.sub]]
      if (line.startsWith("[[") && line.endsWith("]]")) {
        const segments = splitKeyPath(line.slice(2, -2).trim());
        let cursor: Record<string, unknown> = root;
        for (let k = 0; k < segments.length - 1; k += 1) {
          const seg = segments[k];
          if (!(seg in cursor)) cursor[seg] = {};
          const next = cursor[seg];
          cursor = Array.isArray(next) ? (next[next.length - 1] as Record<string, unknown>) : (next as Record<string, unknown>);
        }
        const last = segments[segments.length - 1];
        if (!Array.isArray(cursor[last])) cursor[last] = [];
        const newEntry: Record<string, unknown> = {};
        (cursor[last] as unknown[]).push(newEntry);
        currentTarget = newEntry;
        continue;
      }

      // Standard table: [section.sub]
      if (line.startsWith("[") && line.endsWith("]")) {
        const segments = splitKeyPath(line.slice(1, -1).trim());
        let cursor: Record<string, unknown> = root;
        for (const seg of segments) {
          if (!(seg in cursor) || typeof cursor[seg] !== "object" || cursor[seg] === null) {
            cursor[seg] = {};
          }
          const next = cursor[seg];
          cursor = Array.isArray(next) ? (next[next.length - 1] as Record<string, unknown>) : (next as Record<string, unknown>);
        }
        currentTarget = cursor;
        continue;
      }

      return { ok: false, error: `Line ${i + 1}: unable to parse TOML syntax "${line}".` };
    }

    return { ok: true, value: JSON.stringify(root, null, 2) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid TOML." };
  }
}

function formatTomlKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
}

function formatTomlPrimitive(val: unknown): string {
  if (val === null || val === undefined) return '""';
  if (typeof val === "string") return JSON.stringify(val);
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (Array.isArray(val)) {
    return `[${val.map(formatTomlPrimitive).join(", ")}]`;
  }
  if (typeof val === "object") {
    const entries = Object.entries(val as Record<string, unknown>);
    return `{ ${entries.map(([k, v]) => `${formatTomlKey(k)} = ${formatTomlPrimitive(v)}`).join(", ")} }`;
  }
  return JSON.stringify(String(val));
}

function serializeTomlSection(obj: Record<string, unknown>, prefix: string[], out: string[]) {
  const scalars: Array<[string, unknown]> = [];
  const tables: Array<[string, Record<string, unknown>]> = [];
  const arrayTables: Array<[string, Array<Record<string, unknown>>]> = [];

  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v) && v.length > 0 && v.every((item) => item && typeof item === "object" && !Array.isArray(item))) {
      arrayTables.push([k, v as Array<Record<string, unknown>>]);
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      tables.push([k, v as Record<string, unknown>]);
    } else {
      scalars.push([k, v]);
    }
  }

  if (prefix.length > 0 && (scalars.length > 0 || (tables.length === 0 && arrayTables.length === 0))) {
    if (out.length > 0) out.push("");
    out.push(`[${prefix.map(formatTomlKey).join(".")}]`);
  }
  for (const [k, v] of scalars) {
    out.push(`${formatTomlKey(k)} = ${formatTomlPrimitive(v)}`);
  }
  for (const [k, sub] of tables) {
    serializeTomlSection(sub, [...prefix, k], out);
  }
  for (const [k, list] of arrayTables) {
    const header = [...prefix, k].map(formatTomlKey).join(".");
    for (const item of list) {
      if (out.length > 0) out.push("");
      out.push(`[[${header}]]`);
      for (const [ik, iv] of Object.entries(item)) {
        if (iv && typeof iv === "object" && !Array.isArray(iv)) {
          serializeTomlSection(iv as Record<string, unknown>, [...prefix, k, ik], out);
        } else {
          out.push(`${formatTomlKey(ik)} = ${formatTomlPrimitive(iv)}`);
        }
      }
    }
  }
}

export function jsonToToml(input: string): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const parsed = JSON5.parse(input);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "TOML root must be a JSON object." };
    }
    const out: string[] = [];
    serializeTomlSection(parsed as Record<string, unknown>, [], out);
    return { ok: true, value: out.join("\n") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

/* =========================================================================
 * 2. List / Set Comparer
 * ========================================================================= */

export interface ListCompareOptions {
  trim?: boolean;
  ignoreCase?: boolean;
  sort?: boolean;
}

export interface ListCompareResult {
  leftCount: number;
  rightCount: number;
  intersection: string[];
  onlyLeft: string[];
  onlyRight: string[];
  union: string[];
  symmetricDiff: string[];
}

export function compareLists(leftRaw: string, rightRaw: string, options: ListCompareOptions = {}): ListCompareResult {
  const prep = (raw: string) =>
    raw
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => (options.trim !== false ? line.trim() : line))
      .filter((line) => line.length > 0);

  const leftItems = prep(leftRaw);
  const rightItems = prep(rightRaw);

  const keyOf = (item: string) => (options.ignoreCase ? item.toLowerCase() : item);
  const leftMap = new Map<string, string>();
  const rightMap = new Map<string, string>();
  for (const item of leftItems) if (!leftMap.has(keyOf(item))) leftMap.set(keyOf(item), item);
  for (const item of rightItems) if (!rightMap.has(keyOf(item))) rightMap.set(keyOf(item), item);

  const intersection: string[] = [];
  const onlyLeft: string[] = [];
  const onlyRight: string[] = [];
  const unionMap = new Map<string, string>();

  for (const [k, v] of leftMap.entries()) {
    unionMap.set(k, v);
    if (rightMap.has(k)) intersection.push(v);
    else onlyLeft.push(v);
  }
  for (const [k, v] of rightMap.entries()) {
    if (!unionMap.has(k)) unionMap.set(k, v);
    if (!leftMap.has(k)) onlyRight.push(v);
  }

  const union = [...unionMap.values()];
  const symmetricDiff = [...onlyLeft, ...onlyRight];

  const maybeSort = (arr: string[]) => (options.sort ? [...arr].sort((a, b) => a.localeCompare(b)) : arr);

  return {
    leftCount: leftMap.size,
    rightCount: rightMap.size,
    intersection: maybeSort(intersection),
    onlyLeft: maybeSort(onlyLeft),
    onlyRight: maybeSort(onlyRight),
    union: maybeSort(union),
    symmetricDiff: maybeSort(symmetricDiff),
  };
}

/* =========================================================================
 * 3. UUID & ULID Decoder / Inspector
 * ========================================================================= */

const CROCKFORD_DECODE = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function inspectId(input: string): Result<Record<string, string | number>> {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: "Paste a UUID or ULID to inspect." };

  // ULID (26 Crockford Base32 chars)
  if (/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(trimmed)) {
    const upper = trimmed.toUpperCase();
    let ms = 0;
    for (let i = 0; i < 10; i += 1) {
      const idx = CROCKFORD_DECODE.indexOf(upper[i]);
      if (idx === -1) return { ok: false, error: "Invalid ULID character." };
      ms = ms * 32 + idx;
    }
    return {
      ok: true,
      value: {
        type: "ULID",
        canonical: upper,
        timestampMs: ms,
        timestampIso: new Date(ms).toISOString(),
        randomnessBase32: upper.slice(10),
      },
    };
  }

  // UUID
  const uuidMatch = /^([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})$/i.exec(trimmed);
  if (!uuidMatch) {
    return { ok: false, error: "Enter a valid UUID (36 chars) or ULID (26 chars)." };
  }

  const hex = uuidMatch.slice(1).join("").toLowerCase();
  const canonical = `${uuidMatch[1]}-${uuidMatch[2]}-${uuidMatch[3]}-${uuidMatch[4]}-${uuidMatch[5]}`.toLowerCase();
  const version = Number.parseInt(hex[12], 16);
  const variantNibble = Number.parseInt(hex[16], 16);
  const variant =
    (variantNibble & 0x8) === 0
      ? "NCS Backward Compatible"
      : (variantNibble & 0xc) === 0x8
        ? "RFC 4122 / RFC 9562"
        : (variantNibble & 0xe) === 0xc
          ? "Microsoft GUID"
          : "Reserved";

  const info: Record<string, string | number> = {
    type: `UUID v${version}`,
    canonical,
    version,
    variant,
  };

  if (version === 7) {
    const ms = Number(BigInt(`0x${hex.slice(0, 12)}`));
    info.timestampMs = ms;
    info.timestampIso = new Date(ms).toISOString();
  } else if (version === 1) {
    const timeLow = BigInt(`0x${hex.slice(0, 8)}`);
    const timeMid = BigInt(`0x${hex.slice(8, 12)}`);
    const timeHigh = BigInt(`0x${hex.slice(13, 16)}`);
    const ticks100ns = (timeHigh << 48n) | (timeMid << 32n) | timeLow;
    const GREGORIAN_OFFSET_MS = 12219292800000n;
    const ms = Number(ticks100ns / 10000n - GREGORIAN_OFFSET_MS);
    info.timestampMs = ms;
    info.timestampIso = new Date(ms).toISOString();
  }

  return { ok: true, value: info };
}

/* =========================================================================
 * 5. Password Strength & Entropy Analyzer
 * ========================================================================= */

export interface PasswordAnalysis {
  length: number;
  poolSize: number;
  entropyBits: number;
  score: "Very Weak" | "Weak" | "Fair" | "Strong" | "Very Strong";
  crackTimeOffline: string;
  classes: { lower: boolean; upper: boolean; digits: boolean; symbols: boolean };
}

export function analyzePassword(pwd: string): PasswordAnalysis {
  const lower = /[a-z]/.test(pwd);
  const upper = /[A-Z]/.test(pwd);
  const digits = /\d/.test(pwd);
  const symbols = /[^a-zA-Z0-9]/.test(pwd);
  let poolSize = 0;
  if (lower) poolSize += 26;
  if (upper) poolSize += 26;
  if (digits) poolSize += 10;
  if (symbols) poolSize += 33;

  const entropyBits = pwd.length && poolSize ? Math.round(pwd.length * Math.log2(poolSize) * 10) / 10 : 0;

  // Assume 10^10 guesses/sec offline GPU hash cracking
  const seconds = entropyBits > 0 ? Math.pow(2, entropyBits - 1) / 1e10 : 0;
  const formatCrackTime = (sec: number) => {
    if (sec < 1) return "Instant";
    if (sec < 60) return `${Math.round(sec)} seconds`;
    if (sec < 3600) return `${Math.round(sec / 60)} minutes`;
    if (sec < 86400) return `${Math.round(sec / 3600)} hours`;
    if (sec < 31536000) return `${Math.round(sec / 86400)} days`;
    const years = sec / 31536000;
    if (years < 1e3) return `${Math.round(years)} years`;
    if (years < 1e6) return `${(years / 1e3).toFixed(1)}k years`;
    if (years < 1e9) return `${(years / 1e6).toFixed(1)}M years`;
    return "Centuries+";
  };

  const score: PasswordAnalysis["score"] =
    entropyBits < 35
      ? "Very Weak"
      : entropyBits < 50
        ? "Weak"
        : entropyBits < 65
          ? "Fair"
          : entropyBits < 90
            ? "Strong"
            : "Very Strong";

  return {
    length: pwd.length,
    poolSize,
    entropyBits,
    score,
    crackTimeOffline: formatCrackTime(seconds),
    classes: { lower, upper, digits, symbols },
  };
}

/* =========================================================================
 * 6. WCAG Contrast, CMYK, Palette Ramp & Color-Blindness Simulation
 * ========================================================================= */

export function parseHexRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const full = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function rgbToCmyk(r: number, g: number, b: number): string {
  const rp = r / 255;
  const gp = g / 255;
  const bp = b / 255;
  const k = 1 - Math.max(rp, gp, bp);
  if (k === 1) return "cmyk(0%, 0%, 0%, 100%)";
  const c = Math.round(((1 - rp - k) / (1 - k)) * 100);
  const m = Math.round(((1 - gp - k) / (1 - k)) * 100);
  const y = Math.round(((1 - bp - k) / (1 - k)) * 100);
  return `cmyk(${c}%, ${m}%, ${y}%, ${Math.round(k * 100)}%)`;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function wcagContrast(fgHex: string, bgHex: string): Result<{
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
}> {
  const fg = parseHexRgb(fgHex);
  const bg = parseHexRgb(bgHex);
  if (!fg || !bg) return { ok: false, error: "Provide valid HEX colors for foreground and background." };
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const ratio = Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
  return {
    ok: true,
    value: {
      ratio,
      aaNormal: ratio >= 4.5,
      aaLarge: ratio >= 3.0,
      aaaNormal: ratio >= 7.0,
      aaaLarge: ratio >= 4.5,
    },
  };
}

export function generateColorShades(hex: string): Array<{ step: number; hex: string }> {
  const rgb = parseHexRgb(hex);
  if (!rgb) return [];
  const [r, g, b] = rgb;
  const stops: Array<[number, number]> = [
    [50, 0.9], [100, 0.8], [200, 0.6], [300, 0.4], [400, 0.2],
    [500, 0],
    [600, -0.18], [700, -0.36], [800, -0.54], [900, -0.72], [950, -0.84],
  ];
  return stops.map(([step, factor]) => {
    const mix = (c: number) => (factor >= 0 ? c + (255 - c) * factor : c * (1 + factor));
    return { step, hex: rgbToHex(mix(r), mix(g), mix(b)) };
  });
}

export function simulateColorBlindness(hex: string): Array<{ label: string; hex: string }> {
  const rgb = parseHexRgb(hex);
  if (!rgb) return [];
  const [r, g, b] = rgb;
  const apply = (m: number[]) =>
    rgbToHex(r * m[0] + g * m[1] + b * m[2], r * m[3] + g * m[4] + b * m[5], r * m[6] + g * m[7] + b * m[8]);

  return [
    { label: "Protanopia (No Red)", hex: apply([0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758]) },
    { label: "Deuteranopia (No Green)", hex: apply([0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7]) },
    { label: "Tritanopia (No Blue)", hex: apply([0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525]) },
    { label: "Achromatopsia (Mono)", hex: apply([0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114]) },
  ];
}

/* =========================================================================
 * 7. Additional JSON Codegen: JSON Schema, Python Pydantic, Rust Serde
 * ========================================================================= */

function pascal(key: string): string {
  const cleaned = key
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, chr: string) => chr.toUpperCase())
    .replace(/[^a-zA-Z0-9]/g, "");
  if (!cleaned) return "Model";
  const titled = cleaned[0].toUpperCase() + cleaned.slice(1);
  return /^\d/.test(titled) ? `Model${titled}` : titled;
}

function snake(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .toLowerCase() || "field";
}

export function jsonToJsonSchema(input: string, title = "Root"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const parsed = JSON5.parse(input);
    const build = (val: unknown): Record<string, unknown> => {
      if (val === null) return { type: "null" };
      if (typeof val === "string") return { type: "string" };
      if (typeof val === "boolean") return { type: "boolean" };
      if (typeof val === "number") return { type: Number.isInteger(val) ? "integer" : "number" };
      if (Array.isArray(val)) {
        return { type: "array", items: val.length ? build(val[0]) : {} };
      }
      if (typeof val === "object") {
        const entries = Object.entries(val as Record<string, unknown>);
        return {
          type: "object",
          properties: Object.fromEntries(entries.map(([k, v]) => [k, build(v)])),
          required: entries.map(([k]) => k),
          additionalProperties: false,
        };
      }
      return {};
    };
    const schema = {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      title: pascal(title),
      ...build(parsed),
    };
    return { ok: true, value: JSON.stringify(schema, null, 2) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

export function jsonToPydantic(input: string, rootName = "Root"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const parsed = JSON5.parse(input);
    const classes: string[] = [];
    const used = new Set<string>();
    const unique = (base: string) => {
      let name = pascal(base);
      let idx = 2;
      while (used.has(name)) name = `${pascal(base)}${idx++}`;
      used.add(name);
      return name;
    };

    const infer = (val: unknown, hint: string): string => {
      if (val === null) return "Optional[Any]";
      if (typeof val === "string") return "str";
      if (typeof val === "boolean") return "bool";
      if (typeof val === "number") return Number.isInteger(val) ? "int" : "float";
      if (Array.isArray(val)) {
        if (!val.length) return "list[Any]";
        const elem = [...new Set(val.map((item) => infer(item, `${hint}Item`)))];
        return elem.length === 1 ? `list[${elem[0]}]` : `list[${elem.join(" | ")}]`;
      }
      if (typeof val === "object") {
        const name = unique(hint);
        const entries = Object.entries(val as Record<string, unknown>);
        const lines = entries.map(([k, v]) => {
          const pyField = snake(k);
          const pyType = infer(v, k);
          return pyField === k
            ? `    ${pyField}: ${pyType}`
            : `    ${pyField}: ${pyType} = Field(alias=${JSON.stringify(k)})`;
        });
        classes.push(`class ${name}(BaseModel):\n${lines.length ? lines.join("\n") : "    pass"}`);
        return name;
      }
      return "Any";
    };

    const top = infer(parsed, rootName);
    const header = "from typing import Any, Optional\nfrom pydantic import BaseModel, Field\n";
    if (!classes.length) return { ok: true, value: `${header}\n${pascal(rootName)} = ${top}` };
    return { ok: true, value: `${header}\n\n${classes.join("\n\n\n")}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

export function jsonToRustSerde(input: string, rootName = "Root"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  try {
    const parsed = JSON5.parse(input);
    const structs: string[] = [];
    const used = new Set<string>();
    const unique = (base: string) => {
      let name = pascal(base);
      let idx = 2;
      while (used.has(name)) name = `${pascal(base)}${idx++}`;
      used.add(name);
      return name;
    };

    const infer = (val: unknown, hint: string): string => {
      if (val === null) return "Option<serde_json::Value>";
      if (typeof val === "string") return "String";
      if (typeof val === "boolean") return "bool";
      if (typeof val === "number") return Number.isInteger(val) ? "i64" : "f64";
      if (Array.isArray(val)) {
        if (!val.length) return "Vec<serde_json::Value>";
        const elem = [...new Set(val.map((item) => infer(item, `${hint}Item`)))];
        return elem.length === 1 ? `Vec<${elem[0]}>` : "Vec<serde_json::Value>";
      }
      if (typeof val === "object") {
        const name = unique(hint);
        const entries = Object.entries(val as Record<string, unknown>);
        const lines = entries.map(([k, v]) => {
          const rsField = snake(k);
          const rsType = infer(v, k);
          const rename = rsField !== k ? `    #[serde(rename = ${JSON.stringify(k)})]\n` : "";
          return `${rename}    pub ${rsField}: ${rsType},`;
        });
        structs.push(`#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${name} {\n${lines.join("\n")}\n}`);
        return name;
      }
      return "serde_json::Value";
    };

    const top = infer(parsed, rootName);
    const header = "use serde::{Deserialize, Serialize};\n";
    if (!structs.length) return { ok: true, value: `${header}\npub type ${pascal(rootName)} = ${top};` };
    return { ok: true, value: `${header}\n${structs.reverse().join("\n\n")}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

/* =========================================================================
 * 8. CyberChef-Style Local Data Pipeline Engine
 * ========================================================================= */

export type PipelineOpId =
  | "base64-encode"
  | "base64-decode"
  | "url-encode"
  | "url-decode"
  | "html-encode"
  | "html-decode"
  | "hex-encode"
  | "hex-decode"
  | "gzip-compress"
  | "gzip-decompress"
  | "json-format"
  | "json-minify"
  | "json-sort"
  | "json-path"
  | "json-to-yaml"
  | "yaml-to-json"
  | "uppercase"
  | "lowercase"
  | "trim"
  | "sort-lines"
  | "unique-lines"
  | "reverse"
  | "sha256"
  | "md5"
  | "regex-replace";

export interface PipelineStep {
  id: string;
  op: PipelineOpId;
  arg?: string;
  arg2?: string;
  enabled: boolean;
}

export const PIPELINE_OPS: Array<{ id: PipelineOpId; label: string; group: string; argLabel?: string; arg2Label?: string; defaultArg?: string }> = [
  { id: "base64-encode", label: "Base64 Encode", group: "Encode" },
  { id: "base64-decode", label: "Base64 Decode", group: "Encode" },
  { id: "url-encode", label: "URL Encode", group: "Encode" },
  { id: "url-decode", label: "URL Decode", group: "Encode" },
  { id: "html-encode", label: "HTML Entities Encode", group: "Encode" },
  { id: "html-decode", label: "HTML Entities Decode", group: "Encode" },
  { id: "hex-encode", label: "ASCII → Hex", group: "Encode" },
  { id: "hex-decode", label: "Hex → ASCII", group: "Encode" },
  { id: "gzip-compress", label: "Gzip → Base64", group: "Compression" },
  { id: "gzip-decompress", label: "Base64 → Gunzip", group: "Compression" },
  { id: "json-format", label: "JSON Beautify", group: "Data" },
  { id: "json-minify", label: "JSON Minify", group: "Data" },
  { id: "json-sort", label: "JSON Sort Keys", group: "Data" },
  { id: "json-path", label: "JSONPath Extract", group: "Data", argLabel: "JSONPath", defaultArg: "$" },
  { id: "json-to-yaml", label: "JSON → YAML", group: "Data" },
  { id: "yaml-to-json", label: "YAML → JSON", group: "Data" },
  { id: "trim", label: "Trim Whitespace", group: "Text" },
  { id: "uppercase", label: "UPPERCASE", group: "Text" },
  { id: "lowercase", label: "lowercase", group: "Text" },
  { id: "sort-lines", label: "Sort Lines", group: "Text" },
  { id: "unique-lines", label: "Deduplicate Lines", group: "Text" },
  { id: "reverse", label: "Reverse Text", group: "Text" },
  { id: "regex-replace", label: "Regex Replace", group: "Text", argLabel: "Pattern", arg2Label: "Replacement", defaultArg: "\\s+" },
  { id: "sha256", label: "SHA-256 Digest", group: "Hash" },
  { id: "md5", label: "MD5 Digest", group: "Hash" },
];

export async function runPipelineStep(input: string, step: PipelineStep): Promise<Result<string>> {
  switch (step.op) {
    case "base64-encode": return { ok: true, value: base64Encode(input) };
    case "base64-decode": return base64Decode(input);
    case "url-encode": return { ok: true, value: urlEncode(input) };
    case "url-decode": return urlDecode(input);
    case "html-encode": return { ok: true, value: htmlEntityEncode(input) };
    case "html-decode": return htmlEntityDecode(input);
    case "hex-encode": return { ok: true, value: asciiToHex(input) };
    case "hex-decode": return hexToAscii(input);
    case "gzip-compress": {
      const res = await compressText(input, "gzip", "base64");
      return res.ok ? { ok: true, value: res.value.encoded } : res;
    }
    case "gzip-decompress": {
      const res = await decompressText(input, "gzip", "base64");
      return res.ok ? { ok: true, value: res.value.text } : res;
    }
    case "json-format": return formatJson(input);
    case "json-minify": return formatJson(input, { minify: true });
    case "json-sort": return formatJson(input, { sortKeys: true });
    case "json-path": return queryJsonPath(input, step.arg || "$");
    case "json-to-yaml": return jsonToYaml(input);
    case "yaml-to-json": return yamlToJson(input);
    case "trim": return { ok: true, value: input.trim() };
    case "uppercase": return { ok: true, value: input.toUpperCase() };
    case "lowercase": return { ok: true, value: input.toLowerCase() };
    case "sort-lines": return { ok: true, value: input.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join("\n") };
    case "unique-lines": return { ok: true, value: [...new Set(input.split(/\r?\n/))].join("\n") };
    case "reverse": return { ok: true, value: [...input].reverse().join("") };
    case "regex-replace": {
      try {
        const re = new RegExp(step.arg || "", "g");
        return { ok: true, value: input.replace(re, step.arg2 ?? "") };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : "Invalid regex." };
      }
    }
    case "sha256": {
      const d = await digests(input);
      return { ok: true, value: d["SHA-256"] };
    }
    case "md5": {
      const d = await digests(input);
      return { ok: true, value: d.MD5 };
    }
  }
}

export async function executePipeline(
  input: string,
  steps: PipelineStep[]
): Promise<{ final: Result<string>; trace: Array<{ stepId: string; ok: boolean; preview: string; error?: string }> }> {
  let current = input;
  const trace: Array<{ stepId: string; ok: boolean; preview: string; error?: string }> = [];

  for (const step of steps) {
    if (!step.enabled) continue;
    const res = await runPipelineStep(current, step);
    if (!res.ok) {
      trace.push({ stepId: step.id, ok: false, preview: "", error: res.error });
      return { final: res, trace };
    }
    current = res.value;
    trace.push({
      stepId: step.id,
      ok: true,
      preview: current.length > 120 ? `${current.slice(0, 120)}…` : current,
    });
  }

  return { final: { ok: true, value: current }, trace };
}

/* =========================================================================
 * 9. Network Ports & MIME Types Reference Tables
 * ========================================================================= */

export const COMMON_PORTS: Array<[number, string, string, string]> = [
  [21, "TCP", "FTP", "File Transfer Protocol"],
  [22, "TCP", "SSH / SFTP", "Secure Shell & SFTP"],
  [25, "TCP", "SMTP", "Simple Mail Transfer Protocol"],
  [53, "TCP/UDP", "DNS", "Domain Name System"],
  [67, "UDP", "DHCP", "Dynamic Host Configuration Protocol (Server)"],
  [80, "TCP", "HTTP", "Hypertext Transfer Protocol"],
  [123, "UDP", "NTP", "Network Time Protocol"],
  [143, "TCP", "IMAP", "Internet Message Access Protocol"],
  [389, "TCP/UDP", "LDAP", "Lightweight Directory Access Protocol"],
  [443, "TCP/UDP", "HTTPS / QUIC", "HTTP over TLS & HTTP/3"],
  [465, "TCP", "SMTPS", "SMTP over implicit TLS"],
  [587, "TCP", "SMTP Submission", "Mail submission (STARTTLS)"],
  [636, "TCP", "LDAPS", "LDAP over TLS"],
  [993, "TCP", "IMAPS", "IMAP over TLS"],
  [1433, "TCP", "MSSQL", "Microsoft SQL Server"],
  [1521, "TCP", "Oracle DB", "Oracle TNS Listener"],
  [2375, "TCP", "Docker", "Docker REST API (unencrypted)"],
  [2376, "TCP", "Docker TLS", "Docker REST API (TLS)"],
  [3000, "TCP", "Dev Server", "Node / React / Grafana default"],
  [3306, "TCP", "MySQL / MariaDB", "MySQL database protocol"],
  [3389, "TCP/UDP", "RDP", "Remote Desktop Protocol"],
  [4317, "TCP", "OTLP gRPC", "OpenTelemetry gRPC receiver"],
  [4318, "TCP", "OTLP HTTP", "OpenTelemetry HTTP receiver"],
  [5173, "TCP", "Vite", "Vite default dev server"],
  [5432, "TCP", "PostgreSQL", "PostgreSQL database protocol"],
  [5672, "TCP", "AMQP / RabbitMQ", "Message queue broker"],
  [6379, "TCP", "Redis / Valkey", "In-memory key-value store"],
  [6443, "TCP", "Kubernetes API", "kube-apiserver HTTPS"],
  [8000, "TCP", "HTTP Alt", "Python / Django / FastAPI dev server"],
  [8080, "TCP", "HTTP Proxy / Alt", "Common web & proxy port"],
  [8443, "TCP", "HTTPS Alt", "Alternate HTTPS port"],
  [9000, "TCP", "ClickHouse / MinIO", "ClickHouse native / MinIO API"],
  [9090, "TCP", "Prometheus", "Prometheus server UI"],
  [9092, "TCP", "Kafka", "Apache Kafka broker"],
  [9200, "TCP", "Elasticsearch", "Elasticsearch HTTP REST API"],
  [11211, "TCP/UDP", "Memcached", "Distributed memory cache"],
  [27017, "TCP", "MongoDB", "MongoDB database server"],
];

export const COMMON_MIME_TYPES: Array<[string, string, string]> = [
  [".html / .htm", "text/html", "HTML document"],
  [".css", "text/css", "Cascading Style Sheets"],
  [".js / .mjs", "text/javascript", "JavaScript module/script"],
  [".json", "application/json", "JSON data"],
  [".xml", "application/xml", "XML document"],
  [".yaml / .yml", "application/yaml", "YAML configuration"],
  [".toml", "application/toml", "TOML configuration"],
  [".csv", "text/csv", "Comma-Separated Values"],
  [".md", "text/markdown", "Markdown text"],
  [".txt", "text/plain", "Plain text"],
  [".svg", "image/svg+xml", "Scalable Vector Graphics"],
  [".png", "image/png", "Portable Network Graphics"],
  [".jpg / .jpeg", "image/jpeg", "JPEG image"],
  [".webp", "image/webp", "WebP image"],
  [".avif", "image/avif", "AVIF image"],
  [".gif", "image/gif", "GIF image"],
  [".ico", "image/vnd.microsoft.icon", "Favicon icon"],
  [".woff2", "font/woff2", "WOFF2 web font"],
  [".ttf", "font/ttf", "TrueType font"],
  [".mp3", "audio/mpeg", "MP3 audio"],
  [".wav", "audio/wav", "WAV audio"],
  [".mp4", "video/mp4", "MP4 video"],
  [".webm", "video/webm", "WebM video"],
  [".pdf", "application/pdf", "Adobe PDF document"],
  [".zip", "application/zip", "ZIP archive"],
  [".gz", "application/gzip", "Gzip compressed stream"],
  [".tar", "application/x-tar", "TAR archive"],
  [".wasm", "application/wasm", "WebAssembly binary"],
  [".bin / generic", "application/octet-stream", "Arbitrary binary stream"],
  ["form-urlencoded", "application/x-www-form-urlencoded", "URL-encoded HTML form"],
  ["multipart", "multipart/form-data", "File upload form payload"],
  ["SSE", "text/event-stream", "Server-Sent Events stream"],
];
