import JSON5 from "json5";
import type { Result } from "./utils";

/* =========================================================================
 * 1. JSONPath Evaluator & JSON -> TypeScript / Zod / Go Codegen
 * ========================================================================= */

export function queryJsonPath(input: string, expression: string): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  let root: unknown;
  try {
    root = JSON5.parse(input);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }

  const expr = expression.trim();
  if (!expr || expr === "$") {
    return { ok: true, value: JSON.stringify(root, null, 2) };
  }
  if (!expr.startsWith("$")) {
    return { ok: false, error: 'JSONPath expression must start with "$".' };
  }

  type Token =
    | { kind: "descendant"; key: string }
    | { kind: "prop"; key: string }
    | { kind: "index"; index: number }
    | { kind: "wildcard" };

  const tokens: Token[] = [];
  let i = 1;
  while (i < expr.length) {
    if (expr.startsWith("..", i)) {
      i += 2;
      let key = "";
      while (i < expr.length && !/[.[\]]/.test(expr[i])) {
        key += expr[i++];
      }
      if (!key) return { ok: false, error: "Expected property name after '..'." };
      tokens.push({ kind: "descendant", key });
    } else if (expr[i] === ".") {
      i += 1;
      if (expr[i] === "*") {
        tokens.push({ kind: "wildcard" });
        i += 1;
      } else {
        let key = "";
        while (i < expr.length && !/[.[\]]/.test(expr[i])) {
          key += expr[i++];
        }
        if (!key) return { ok: false, error: "Expected property name after '.'." };
        tokens.push({ kind: "prop", key });
      }
    } else if (expr[i] === "[") {
      const end = expr.indexOf("]", i);
      if (end === -1) return { ok: false, error: "Unterminated '[' in JSONPath." };
      const inner = expr.slice(i + 1, end).trim();
      i = end + 1;
      if (inner === "*") {
        tokens.push({ kind: "wildcard" });
      } else if (/^-?\d+$/.test(inner)) {
        tokens.push({ kind: "index", index: Number(inner) });
      } else if (/^['"].*['"]$/.test(inner)) {
        tokens.push({ kind: "prop", key: inner.slice(1, -1) });
      } else {
        return { ok: false, error: `Unsupported bracket selector: [${inner}]` };
      }
    } else {
      return { ok: false, error: `Unexpected character '${expr[i]}' at position ${i}.` };
    }
  }

  const collectDescendants = (node: unknown, key: string, acc: unknown[]) => {
    if (Array.isArray(node)) {
      for (const item of node) collectDescendants(item, key, acc);
    } else if (node && typeof node === "object") {
      const rec = node as Record<string, unknown>;
      if (key === "*") {
        for (const val of Object.values(rec)) acc.push(val);
      } else if (key in rec) {
        acc.push(rec[key]);
      }
      for (const val of Object.values(rec)) collectDescendants(val, key, acc);
    }
  };

  let current: unknown[] = [root];
  for (const token of tokens) {
    const next: unknown[] = [];
    for (const item of current) {
      if (token.kind === "prop") {
        if (item && typeof item === "object" && !Array.isArray(item) && token.key in item) {
          next.push((item as Record<string, unknown>)[token.key]);
        }
      } else if (token.kind === "index") {
        if (Array.isArray(item)) {
          const idx = token.index < 0 ? item.length + token.index : token.index;
          if (idx >= 0 && idx < item.length) next.push(item[idx]);
        }
      } else if (token.kind === "wildcard") {
        if (Array.isArray(item)) {
          next.push(...item);
        } else if (item && typeof item === "object") {
          next.push(...Object.values(item as Record<string, unknown>));
        }
      } else if (token.kind === "descendant") {
        collectDescendants(item, token.key, next);
      }
    }
    current = next;
  }

  return { ok: true, value: JSON.stringify(current.length === 1 ? current[0] : current, null, 2) };
}

function toPascalCase(key: string): string {
  const cleaned = key
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, chr: string) => chr.toUpperCase())
    .replace(/[^a-zA-Z0-9]/g, "");
  if (!cleaned) return "Field";
  const titled = cleaned[0].toUpperCase() + cleaned.slice(1);
  return /^\d/.test(titled) ? `Field${titled}` : titled;
}

export function jsonToTypeScript(input: string, rootName = "Root"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  let parsed: unknown;
  try {
    parsed = JSON5.parse(input);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }

  const interfaces: string[] = [];
  const usedNames = new Set<string>();

  const uniqueName = (base: string) => {
    let name = toPascalCase(base);
    let idx = 2;
    while (usedNames.has(name)) {
      name = `${toPascalCase(base)}${idx++}`;
    }
    usedNames.add(name);
    return name;
  };

  const inferType = (val: unknown, hint: string): string => {
    if (val === null) return "null";
    if (Array.isArray(val)) {
      if (val.length === 0) return "unknown[]";
      const types = [...new Set(val.map((item) => inferType(item, `${hint}Item`)))];
      return types.length === 1 ? `${types[0]}[]` : `Array<${types.join(" | ")}>`;
    }
    if (typeof val === "object") {
      const name = uniqueName(hint);
      const entries = Object.entries(val as Record<string, unknown>);
      const fields = entries.map(([k, v]) => {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        return `  ${safeKey}: ${inferType(v, k)};`;
      });
      interfaces.push(`export interface ${name} {\n${fields.join("\n")}\n}`);
      return name;
    }
    return typeof val;
  };

  const topType = inferType(parsed, rootName);
  if (!interfaces.length) {
    return { ok: true, value: `export type ${toPascalCase(rootName)} = ${topType};` };
  }
  return { ok: true, value: interfaces.reverse().join("\n\n") };
}

export function jsonToZod(input: string, rootName = "rootSchema"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  let parsed: unknown;
  try {
    parsed = JSON5.parse(input);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }

  const infer = (val: unknown, depth: number): string => {
    const pad = "  ".repeat(depth);
    const nextPad = "  ".repeat(depth + 1);
    if (val === null) return "z.null()";
    if (typeof val === "string") return "z.string()";
    if (typeof val === "number") return Number.isInteger(val) ? "z.number().int()" : "z.number()";
    if (typeof val === "boolean") return "z.boolean()";
    if (Array.isArray(val)) {
      if (!val.length) return "z.array(z.unknown())";
      const variants = [...new Set(val.map((item) => infer(item, depth)))];
      return variants.length === 1 ? `z.array(${variants[0]})` : `z.array(z.union([${variants.join(", ")}]))`;
    }
    if (typeof val === "object") {
      const entries = Object.entries(val as Record<string, unknown>);
      if (!entries.length) return "z.object({})";
      const fields = entries.map(([k, v]) => {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        return `${nextPad}${safeKey}: ${infer(v, depth + 1)},`;
      });
      return `z.object({\n${fields.join("\n")}\n${pad}})`;
    }
    return "z.unknown()";
  };

  return {
    ok: true,
    value: `import { z } from "zod";\n\nexport const ${rootName} = ${infer(parsed, 0)};\nexport type ${toPascalCase(rootName.replace(/Schema$/, "") || "Root")} = z.infer<typeof ${rootName}>;`,
  };
}

export function jsonToGoStruct(input: string, rootName = "Root"): Result<string> {
  if (!input.trim()) return { ok: true, value: "" };
  let parsed: unknown;
  try {
    parsed = JSON5.parse(input);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }

  const structs: string[] = [];
  const usedNames = new Set<string>();
  const uniqueName = (base: string) => {
    let name = toPascalCase(base);
    let idx = 2;
    while (usedNames.has(name)) name = `${toPascalCase(base)}${idx++}`;
    usedNames.add(name);
    return name;
  };

  const inferGoType = (val: unknown, hint: string): string => {
    if (val === null) return "any";
    if (typeof val === "string") return "string";
    if (typeof val === "boolean") return "bool";
    if (typeof val === "number") return Number.isInteger(val) ? "int64" : "float64";
    if (Array.isArray(val)) {
      if (!val.length) return "[]any";
      const elemTypes = [...new Set(val.map((item) => inferGoType(item, `${hint}Item`)))];
      return elemTypes.length === 1 ? `[]${elemTypes[0]}` : "[]any";
    }
    if (typeof val === "object") {
      const name = uniqueName(hint);
      const entries = Object.entries(val as Record<string, unknown>);
      const lines = entries.map(([k, v]) => `\t${toPascalCase(k)} ${inferGoType(v, k)} \`json:"${k}"\``);
      structs.push(`type ${name} struct {\n${lines.join("\n")}\n}`);
      return name;
    }
    return "any";
  };

  const top = inferGoType(parsed, rootName);
  if (!structs.length) {
    return { ok: true, value: `type ${toPascalCase(rootName)} ${top}` };
  }
  return { ok: true, value: structs.reverse().join("\n\n") };
}

/* =========================================================================
 * 2. CIDR / IPv4 Subnet Calculator
 * ========================================================================= */

export interface CidrInfo {
  input: string;
  ip: string;
  prefix: number;
  networkAddress: string;
  broadcastAddress: string;
  subnetMask: string;
  wildcardMask: string;
  firstUsable: string;
  lastUsable: string;
  totalAddresses: number;
  usableHosts: number;
  ipClass: string;
  scope: string;
  binaryIp: string;
  binaryMask: string;
}

function ipToUint32(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

function uint32ToIp(val: number): string {
  return [(val >>> 24) & 255, (val >>> 16) & 255, (val >>> 8) & 255, val & 255].join(".");
}

function uint32ToBinary(val: number): string {
  return [(val >>> 24) & 255, (val >>> 16) & 255, (val >>> 8) & 255, val & 255]
    .map((n) => n.toString(2).padStart(8, "0"))
    .join(".");
}

export function calculateCidr(input: string): Result<CidrInfo> {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: "Enter an IPv4 CIDR block, e.g. 192.168.1.10/24." };

  const [ipPart, prefixPart] = trimmed.split("/");
  const ipNum = ipToUint32(ipPart);
  if (ipNum === null) return { ok: false, error: "Enter a valid IPv4 address." };

  const prefix = prefixPart === undefined ? 32 : Number(prefixPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return { ok: false, error: "CIDR prefix must be between /0 and /32." };
  }

  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const wildcard = (~mask) >>> 0;
  const network = (ipNum & mask) >>> 0;
  const broadcast = (network | wildcard) >>> 0;
  const totalAddresses = Math.pow(2, 32 - prefix);

  let usableHosts: number;
  let firstUsable: string;
  let lastUsable: string;
  if (prefix === 32) {
    usableHosts = 1;
    firstUsable = uint32ToIp(network);
    lastUsable = uint32ToIp(network);
  } else if (prefix === 31) {
    // RFC 3021 point-to-point link
    usableHosts = 2;
    firstUsable = uint32ToIp(network);
    lastUsable = uint32ToIp(broadcast);
  } else {
    usableHosts = Math.max(0, totalAddresses - 2);
    firstUsable = uint32ToIp((network + 1) >>> 0);
    lastUsable = uint32ToIp((broadcast - 1) >>> 0);
  }

  const firstOctet = (ipNum >>> 24) & 255;
  const secondOctet = (ipNum >>> 16) & 255;
  const ipClass =
    firstOctet < 128 ? "Class A" : firstOctet < 192 ? "Class B" : firstOctet < 224 ? "Class C" : firstOctet < 240 ? "Class D (Multicast)" : "Class E (Reserved)";

  let scope = "Public";
  if (firstOctet === 10 || (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) || (firstOctet === 192 && secondOctet === 168)) {
    scope = "Private (RFC 1918)";
  } else if (firstOctet === 127) {
    scope = "Loopback";
  } else if (firstOctet === 169 && secondOctet === 254) {
    scope = "Link-Local";
  } else if (firstOctet === 100 && secondOctet >= 64 && secondOctet <= 127) {
    scope = "CGNAT (RFC 6598)";
  }

  return {
    ok: true,
    value: {
      input: `${uint32ToIp(network)}/${prefix}`,
      ip: uint32ToIp(ipNum),
      prefix,
      networkAddress: uint32ToIp(network),
      broadcastAddress: uint32ToIp(broadcast),
      subnetMask: uint32ToIp(mask),
      wildcardMask: uint32ToIp(wildcard),
      firstUsable,
      lastUsable,
      totalAddresses,
      usableHosts,
      ipClass,
      scope,
      binaryIp: uint32ToBinary(ipNum),
      binaryMask: uint32ToBinary(mask),
    },
  };
}

/* =========================================================================
 * 3. Unix Chmod Permissions Calculator
 * ========================================================================= */

export interface ChmodState {
  special: { setuid: boolean; setgid: boolean; sticky: boolean };
  owner: { r: boolean; w: boolean; x: boolean };
  group: { r: boolean; w: boolean; x: boolean };
  public: { r: boolean; w: boolean; x: boolean };
}

export function chmodToOctal(state: ChmodState): string {
  const triad = (t: { r: boolean; w: boolean; x: boolean }) => (t.r ? 4 : 0) + (t.w ? 2 : 0) + (t.x ? 1 : 0);
  const spec = (state.special.setuid ? 4 : 0) + (state.special.setgid ? 2 : 0) + (state.special.sticky ? 1 : 0);
  const base = `${triad(state.owner)}${triad(state.group)}${triad(state.public)}`;
  return spec > 0 ? `${spec}${base}` : base;
}

export function chmodToSymbolic(state: ChmodState): string {
  const fmt = (t: { r: boolean; w: boolean; x: boolean }, specialBit: boolean, lower: string, upper: string) => {
    const r = t.r ? "r" : "-";
    const w = t.w ? "w" : "-";
    const x = specialBit ? (t.x ? lower : upper) : t.x ? "x" : "-";
    return `${r}${w}${x}`;
  };
  return (
    fmt(state.owner, state.special.setuid, "s", "S") +
    fmt(state.group, state.special.setgid, "s", "S") +
    fmt(state.public, state.special.sticky, "t", "T")
  );
}

export function parseChmodOctal(input: string): Result<ChmodState> {
  const trimmed = input.trim();
  if (!/^[0-7]{3,4}$/.test(trimmed)) {
    return { ok: false, error: "Enter a 3- or 4-digit octal mode (e.g. 755 or 4755)." };
  }
  const padded = trimmed.length === 3 ? `0${trimmed}` : trimmed;
  const [s, o, g, p] = [...padded].map((d) => Number.parseInt(d, 8));
  const toTriad = (n: number) => ({ r: Boolean(n & 4), w: Boolean(n & 2), x: Boolean(n & 1) });
  return {
    ok: true,
    value: {
      special: { setuid: Boolean(s & 4), setgid: Boolean(s & 2), sticky: Boolean(s & 1) },
      owner: toTriad(o),
      group: toTriad(g),
      public: toTriad(p),
    },
  };
}

export function parseChmodSymbolic(input: string): Result<ChmodState> {
  const trimmed = input.trim().replace(/^[-dlcbps]/, "");
  if (trimmed.length !== 9) {
    return { ok: false, error: "Enter a 9-character symbolic mode (e.g. rwxr-xr-x)." };
  }
  const [or, ow, ox, gr, gw, gx, pr, pw, px] = [...trimmed];
  if (!/[r-]/.test(or) || !/[w-]/.test(ow) || !/[xsS-]/.test(ox) || !/[r-]/.test(gr) || !/[w-]/.test(gw) || !/[xsS-]/.test(gx) || !/[r-]/.test(pr) || !/[w-]/.test(pw) || !/[xtT-]/.test(px)) {
    return { ok: false, error: "Invalid symbolic permission string." };
  }
  return {
    ok: true,
    value: {
      special: {
        setuid: ox === "s" || ox === "S",
        setgid: gx === "s" || gx === "S",
        sticky: px === "t" || px === "T",
      },
      owner: { r: or === "r", w: ow === "w", x: ox === "x" || ox === "s" },
      group: { r: gr === "r", w: gw === "w", x: gx === "x" || gx === "s" },
      public: { r: pr === "r", w: pw === "w", x: px === "x" || px === "t" },
    },
  };
}

/* =========================================================================
 * 4. HTTP Request Builder & cURL Importer
 * ========================================================================= */

export interface HttpRequestState {
  method: string;
  url: string;
  headers: Array<{ id: string; name: string; value: string }>;
  body: string;
  auth: string;
  timeout: string;
  output: string;
  follow: boolean;
  insecure: boolean;
  compressed: boolean;
}

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function splitFirstColon(value: string): [string, string] {
  const idx = value.indexOf(":");
  return idx === -1 ? [value, ""] : [value.slice(0, idx), value.slice(idx + 1)];
}

export function buildHttpCommands(request: HttpRequestState) {
  const method = request.method || "GET";
  const url = request.url.trim() || "https://api.example.com/users";
  const headers = request.headers
    .map((h) => [h.name.trim(), h.value.trim()] as const)
    .filter(([name, value]) => name || value);

  const timeoutNum = Number(request.timeout.trim());
  const validTimeout = request.timeout.trim() !== "" && Number.isFinite(timeoutNum) && timeoutNum > 0 ? String(timeoutNum) : "";

  // cURL
  const curl = ["curl", "-X", method, shellQuote(url)];
  headers.forEach(([name, value]) => curl.push("-H", shellQuote(`${name}: ${value}`)));
  if (request.body.trim()) curl.push("--data-raw", shellQuote(request.body.trim()));
  if (request.auth.trim()) curl.push("-u", shellQuote(request.auth.trim()));
  if (validTimeout) curl.push("--max-time", validTimeout);
  if (request.output.trim()) curl.push("--output", shellQuote(request.output.trim()));
  if (request.follow) curl.push("--location");
  if (request.insecure) curl.push("--insecure");
  if (request.compressed) curl.push("--compressed");

  // Wget
  const wget = ["wget", "--method", method, shellQuote(url)];
  headers.forEach(([name, value]) => wget.push("--header", shellQuote(`${name}: ${value}`)));
  if (request.body.trim()) wget.push("--body-data", shellQuote(request.body.trim()));
  if (request.auth.trim()) {
    const [user, pass] = splitFirstColon(request.auth.trim());
    wget.push("--user", shellQuote(user), "--password", shellQuote(pass));
  }
  if (validTimeout) wget.push("--timeout", validTimeout);
  if (request.output.trim()) wget.push("-O", shellQuote(request.output.trim()));
  if (request.follow) wget.push("--max-redirect=20");
  if (request.insecure) wget.push("--no-check-certificate");

  // Python requests
  const headerObject = headers.length
    ? `headers = {\n${headers.map(([name, value]) => `    ${JSON.stringify(name)}: ${JSON.stringify(value)},`).join("\n")}\n}`
    : "headers = {}";
  const [authUser, authPass] = splitFirstColon(request.auth.trim());
  const requestArgs = [
    `method=${JSON.stringify(method)}`,
    `url=${JSON.stringify(url)}`,
    "headers=headers",
    request.body.trim() ? `data=${JSON.stringify(request.body.trim())}` : "",
    request.auth.trim() ? `auth=(${JSON.stringify(authUser)}, ${JSON.stringify(authPass)})` : "",
    validTimeout ? `timeout=${validTimeout}` : "",
    request.insecure ? "verify=False" : "",
    request.follow ? "allow_redirects=True" : "allow_redirects=False",
  ].filter(Boolean);
  const requestsLines = [
    "import requests",
    "",
    headerObject,
    "",
    `response = requests.request(${requestArgs.join(", ")})`,
    "print(response.status_code)",
  ];
  if (request.output.trim()) {
    requestsLines.push(`with open(${JSON.stringify(request.output.trim())}, "wb") as f:\n    f.write(response.content)`);
  } else {
    requestsLines.push("print(response.text)");
  }

  // JavaScript fetch
  const fetchHeaders = [...headers];
  if (request.auth.trim()) {
    fetchHeaders.push(["Authorization", `Basic ${btoa(request.auth.trim())}`]);
  }
  const fetchInit: string[] = [`  method: ${JSON.stringify(method)}`];
  if (fetchHeaders.length) {
    fetchInit.push(
      `  headers: {\n${fetchHeaders.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}\n  }`
    );
  }
  if (request.body.trim() && method !== "GET" && method !== "HEAD") {
    fetchInit.push(`  body: ${JSON.stringify(request.body.trim())}`);
  }
  if (!request.follow) fetchInit.push(`  redirect: "manual"`);
  if (validTimeout) fetchInit.push(`  signal: AbortSignal.timeout(${Number(validTimeout) * 1000})`);
  const fetchCode = `const response = await fetch(${JSON.stringify(url)}, {\n${fetchInit.join(",\n")}\n});\nconst text = await response.text();\nconsole.log(response.status, text);`;

  // Axios
  const axiosProps: string[] = [
    `  method: ${JSON.stringify(method)}`,
    `  url: ${JSON.stringify(url)}`,
  ];
  if (headers.length) {
    axiosProps.push(
      `  headers: {\n${headers.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}\n  }`
    );
  }
  if (request.body.trim()) axiosProps.push(`  data: ${JSON.stringify(request.body.trim())}`);
  if (request.auth.trim()) {
    axiosProps.push(`  auth: { username: ${JSON.stringify(authUser)}, password: ${JSON.stringify(authPass)} }`);
  }
  if (validTimeout) axiosProps.push(`  timeout: ${Number(validTimeout) * 1000}`);
  if (!request.follow) axiosProps.push(`  maxRedirects: 0`);
  const axiosCode = `import axios from "axios";\n\nconst response = await axios({\n${axiosProps.join(",\n")}\n});\nconsole.log(response.status, response.data);`;

  // HTTPie
  const httpie = ["http"];
  if (request.follow) httpie.push("--follow");
  if (request.insecure) httpie.push("--verify=no");
  if (validTimeout) httpie.push(`--timeout=${validTimeout}`);
  if (request.auth.trim()) httpie.push("-a", shellQuote(request.auth.trim()));
  if (request.output.trim()) httpie.push("-o", shellQuote(request.output.trim()));
  httpie.push(method, shellQuote(url));
  headers.forEach(([k, v]) => httpie.push(shellQuote(`${k}:${v}`)));
  const httpieCmd = request.body.trim()
    ? `echo ${shellQuote(request.body.trim())} | ${httpie.join(" ")}`
    : httpie.join(" ");

  // Go net/http
  const goLines = [
    `package main`,
    ``,
    `import (`,
    `\t"fmt"`,
    `\t"io"`,
    `\t"net/http"`,
    ...(request.body.trim() ? [`\t"strings"`] : []),
    ...(validTimeout ? [`\t"time"`] : []),
    `)`,
    ``,
    `func main() {`,
    ...(request.body.trim()
      ? [`\tbody := strings.NewReader(${JSON.stringify(request.body.trim())})`, `\treq, err := http.NewRequest(${JSON.stringify(method)}, ${JSON.stringify(url)}, body)`]
      : [`\treq, err := http.NewRequest(${JSON.stringify(method)}, ${JSON.stringify(url)}, nil)`]),
    `\tif err != nil { panic(err) }`,
    ...headers.map(([k, v]) => `\treq.Header.Set(${JSON.stringify(k)}, ${JSON.stringify(v)})`),
    ...(request.auth.trim() ? [`\treq.SetBasicAuth(${JSON.stringify(authUser)}, ${JSON.stringify(authPass)})`] : []),
    `\tclient := &http.Client{${validTimeout ? `Timeout: ${validTimeout} * time.Second` : ""}}`,
    `\tresp, err := client.Do(req)`,
    `\tif err != nil { panic(err) }`,
    `\tdefer resp.Body.Close()`,
    `\tdata, _ := io.ReadAll(resp.Body)`,
    `\tfmt.Println(resp.StatusCode, string(data))`,
    `}`,
  ];

  return {
    curl: curl.filter(Boolean).join(" "),
    wget: wget.filter(Boolean).join(" "),
    requests: requestsLines.join("\n"),
    fetch: fetchCode,
    axios: axiosCode,
    httpie: httpieCmd,
    go: goLines.join("\n"),
  };
}

function tokenizeShellCommand(input: string): string[] {
  const normalized = input.replace(/\\\r?\n/g, " ").trim();
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else current += ch;
    } else if (quote === '"') {
      if (ch === "\\" && i + 1 < normalized.length) {
        current += normalized[++i];
      } else if (ch === '"') {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === "\\" && i + 1 < normalized.length) {
      current += normalized[++i];
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

export function parseCurlCommand(input: string): Result<HttpRequestState> {
  const tokens = tokenizeShellCommand(input);
  if (!tokens.length || tokens[0].toLowerCase() !== "curl") {
    return { ok: false, error: 'Command must start with "curl".' };
  }

  let method = "";
  let url = "";
  const headers: Array<{ id: string; name: string; value: string }> = [];
  const dataParts: string[] = [];
  let auth = "";
  let timeout = "";
  let output = "";
  let follow = false;
  let insecure = false;
  let compressed = false;

  for (let i = 1; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const next = () => tokens[++i] ?? "";
    if (tok === "-X" || tok === "--request") {
      method = next().toUpperCase();
    } else if (tok === "-H" || tok === "--header") {
      const [name, value] = splitFirstColon(next());
      headers.push({ id: `${i}-${Math.random()}`, name: name.trim(), value: value.trim() });
    } else if (tok === "-d" || tok === "--data" || tok === "--data-raw" || tok === "--data-binary" || tok === "--data-urlencode") {
      dataParts.push(next());
    } else if (tok === "-u" || tok === "--user") {
      auth = next();
    } else if (tok === "-m" || tok === "--max-time") {
      timeout = next();
    } else if (tok === "-o" || tok === "--output") {
      output = next();
    } else if (tok === "-L" || tok === "--location") {
      follow = true;
    } else if (tok === "-k" || tok === "--insecure") {
      insecure = true;
    } else if (tok === "--compressed") {
      compressed = true;
    } else if (tok === "-A" || tok === "--user-agent") {
      headers.push({ id: `${i}-${Math.random()}`, name: "User-Agent", value: next() });
    } else if (tok === "-b" || tok === "--cookie") {
      headers.push({ id: `${i}-${Math.random()}`, name: "Cookie", value: next() });
    } else if (!tok.startsWith("-") && !url) {
      url = tok;
    }
  }

  if (!url) return { ok: false, error: "Could not find a URL in the cURL command." };
  const body = dataParts.join("&");
  if (!method) method = body ? "POST" : "GET";

  return {
    ok: true,
    value: {
      method,
      url,
      headers,
      body,
      auth,
      timeout,
      output,
      follow,
      insecure,
      compressed,
    },
  };
}

/* =========================================================================
 * 5. Smart Auto-Detect ("Paste & Detect")
 * ========================================================================= */

export interface ToolSuggestion {
  toolId: string;
  reason: string;
  confidence: number;
}

export function detectInputTools(input: string): ToolSuggestion[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  const suggestions: ToolSuggestion[] = [];
  const add = (toolId: string, reason: string, confidence: number) => {
    if (!suggestions.some((s) => s.toolId === toolId)) {
      suggestions.push({ toolId, reason, confidence });
    }
  };

  if (/^-----BEGIN CERTIFICATE-----/.test(trimmed)) {
    add("certificate-decoder", "PEM X.509 Certificate", 100);
  }
  if (/^devutils-aes-v1:/.test(trimmed)) {
    add("aes-crypto", "AES-256-GCM Encrypted Token", 100);
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed) || /^[0-9A-HJKMNP-TV-Z]{26}$/.test(trimmed)) {
    add("uuid-generator", "UUID / ULID Inspector", 95);
  }
  if (/^\[[a-zA-Z0-9_.-]+\]\s*$/m.test(trimmed) && /^[a-zA-Z0-9_.-]+\s*=\s*/m.test(trimmed)) {
    add("json-toml", "TOML configuration", 91);
  }
  if (/^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*$/.test(trimmed)) {
    add("jwt-decoder", "JSON Web Token (JWT)", 98);
  }
  if (/^docker\s+(?:container\s+)?run\s+/i.test(trimmed)) {
    add("docker-compose-converter", "Docker run command", 97);
  }
  if (/^curl\s+/i.test(trimmed)) {
    add("cli-builder", "cURL HTTP request", 96);
  }
  if (/^H4sI[A-Za-z0-9+/=_-]{8,}$/.test(trimmed)) {
    add("gzip-coder", "Base64 Gzip payload", 95);
  }
  if (/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(trimmed)) {
    add("cidr-calculator", "IPv4 CIDR block", 95);
  }
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed) || /^([0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}$/i.test(trimmed)) {
    add("ip-lookup", "IP address", 92);
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    add("url-parser-builder", "HTTP(S) URL", 90);
    add("qr-coder", "Encode URL as QR code", 60);
    if (/%[0-9a-f]{2}/i.test(trimmed)) add("url-coder", "Percent-encoded URL", 86);
  }
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed) || /^(rgb|hsl)a?\([^)]+\)$/i.test(trimmed)) {
    add("color-converter", "CSS Color value", 94);
  }
  if (/^[0-7]{3,4}$/.test(trimmed) && Number(trimmed) <= 7777 && trimmed.length >= 3) {
    if (/^[0-7]{3}$/.test(trimmed) && ["755", "644", "777", "600", "700", "664", "750", "400"].includes(trimmed)) {
      add("chmod-calculator", "Unix chmod octal mode", 88);
    }
  }
  if (/^[-r][-w][-xsS][-r][-w][-xsS][-r][-w][-xtT]$/.test(trimmed)) {
    add("chmod-calculator", "Unix symbolic permissions", 94);
  }
  if (/^(\S+\s+){4}\S+$/.test(trimmed) && /^[\d*/,\-?A-Za-z\s]+$/.test(trimmed) && /[*\/,]/.test(trimmed)) {
    add("cron-job-parser", "Cron schedule expression", 89);
  }
  if (/^-?\d{9,13}$/.test(trimmed) || /^\d{4}-\d{2}-\d{2}(T|\s)\d{2}:\d{2}/.test(trimmed)) {
    add("date-converter", "Unix timestamp or ISO date", 87);
  }
  if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    try {
      const parsed = JSON5.parse(trimmed);
      add("json-formatter", "JSON / JSON5 payload", 95);
      add("json-yaml", "Convert JSON to YAML", 75);
      add("json-xml", "Convert JSON to XML", 70);
      if (Array.isArray(parsed)) add("json-csv", "Convert JSON array to CSV", 72);
    } catch {
      // not valid JSON
    }
  }
  if (/^<\?xml|^<[a-zA-Z][\w:-]*[\s>]/.test(trimmed) && trimmed.endsWith(">")) {
    if (/<svg[\s>]/i.test(trimmed)) {
      add("svg-tools", "SVG graphic", 96);
    } else if (/<!doctype html|<html|<div|<p|<body|<h1/i.test(trimmed)) {
      add("html-preview", "HTML document", 88);
      add("web-formatter", "Format HTML", 80);
    } else {
      add("xml-formatter", "XML document", 88);
      add("json-xml", "Convert XML to JSON", 82);
    }
  }
  if (/^(?:export\s+)?[A-Z][A-Z0-9_]*=.+$/m.test(trimmed) && trimmed.includes("=")) {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#"));
    if (lines.length >= 1 && lines.every((l) => /^(?:export\s+)?[A-Za-z_][A-Za-z0-9_.-]*=/.test(l.trim()))) {
      add("env-converter", ".env configuration", 91);
    }
  }
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|WITH)\b/i.test(trimmed)) {
    add("sql-formatter", "SQL query", 88);
  }
  if (/^([0-9a-f]{2}[\s:-]?){4,}$/i.test(trimmed) && trimmed.replace(/[\s:-]/g, "").length % 2 === 0) {
    add("hex-ascii", "Hexadecimal bytes", 78);
  }
  if (/^(data:[^;]+;base64,)?[A-Za-z0-9+/=_-]{16,}$/.test(trimmed) && !/\s/.test(trimmed) && trimmed.length % 4 === 0) {
    add("base64-coder", "Base64 string", 74);
  }
  if (/^services:\s*$/m.test(trimmed) && /image:/m.test(trimmed)) {
    add("docker-compose-converter", "Docker Compose YAML", 93);
  }
  if (/^\w[\w-]*:\s+\S/m.test(trimmed) && trimmed.includes("\n") && !trimmed.startsWith("{")) {
    add("json-yaml", "YAML document", 76);
  }
  if (/^#{1,3}\s+.+/m.test(trimmed)) {
    add("markdown-preview", "Markdown document", 74);
  }
  if (/^[a-zA-Z][a-zA-Z0-9_-]{3,80}$/.test(trimmed) && (/[_-]/.test(trimmed) || (/[a-z]/.test(trimmed) && /[A-Z]/.test(trimmed)))) {
    add("case-converter", "Convert identifier casing", 65);
  }

  return suggestions.sort((a, b) => b.confidence - a.confidence).slice(0, 5);
}
