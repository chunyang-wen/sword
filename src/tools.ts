import {
  Binary,
  BookOpen,
  Braces,
  Calendar,
  CaseSensitive,
  Clock,
  Code2,
  Diff,
  Eye,
  FileCode2,
  FileCog,
  FileKey2,
  FileJson2,
  FileText,
  Fingerprint,
  HardDrive,
  Hash,
  Image,
  ImageDown,
  Info,
  KeyRound,
  Keyboard,
  Link,
  ListChecks,
  Lock,
  LockKeyhole,
  MapPin,
  Network,
  Package,
  Palette,
  QrCode,
  Regex,
  Ruler,
  ScanText,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Table2,
  Terminal,
  Text,
  Type,
  Waypoints,
  Workflow,
  WrapText,
} from "lucide-react";
import type { ComponentType } from "react";

export type ToolStatus = "ready";

export type ToolCategoryId =
  | "general"
  | "converters"
  | "text"
  | "formatters"
  | "encoders"
  | "generators"
  | "network"
  | "cli";

export interface ToolDefinition {
  id: string;
  title: string;
  subtitle: string;
  category: ToolCategoryId;
  route: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  status: ToolStatus;
  limitation?: string;
}

export const categories: Record<ToolCategoryId, string> = {
  general: "General",
  converters: "Converters",
  text: "Text",
  formatters: "Formatters",
  encoders: "Encoders / Decoders",
  generators: "Generators",
  network: "Network",
  cli: "CLI",
};

export const tools: ToolDefinition[] = [
  { id: "basic-info", title: "Basic Info", subtitle: "Inspect IP, location, browser, and device metrics", category: "general", route: "#/tools/basic-info", icon: Info, status: "ready" },
  { id: "data-pipeline", title: "Data Pipeline", subtitle: "CyberChef-style multi-step local recipe builder for chained transforms", category: "general", route: "#/tools/data-pipeline", icon: Workflow, status: "ready" },
  { id: "keycode-inspector", title: "Keycode Inspector", subtitle: "Press any key to inspect event.key, code, keyCode, and modifiers", category: "general", route: "#/tools/keycode-inspector", icon: Keyboard, status: "ready" },
  { id: "json-yaml", title: "JSON ⇄ YAML", subtitle: "Convert payloads between formats", category: "converters", route: "#/tools/json-yaml", icon: FileJson2, status: "ready" },
  { id: "json-toml", title: "JSON ⇄ TOML", subtitle: "Convert Cargo.toml, pyproject.toml, and JSON payloads bidirectionally", category: "converters", route: "#/tools/json-toml", icon: FileCode2, status: "ready" },
  { id: "json-csv", title: "JSON ⇄ CSV", subtitle: "Convert arrays and tabular data between JSON and CSV", category: "converters", route: "#/tools/json-csv", icon: Table2, status: "ready" },
  { id: "json-xml", title: "JSON ⇄ XML", subtitle: "Convert structured documents between JSON and XML", category: "converters", route: "#/tools/json-xml", icon: FileCode2, status: "ready" },
  { id: "env-converter", title: ".env Converter", subtitle: "Convert .env files to JSON, Docker, Shell, K8s ConfigMap/Secret, or masked output", category: "converters", route: "#/tools/env-converter", icon: FileCog, status: "ready" },
  { id: "number-base", title: "Number Base", subtitle: "Translate values across bases", category: "converters", route: "#/tools/number-base", icon: Binary, status: "ready" },
  { id: "date-converter", title: "Date Converter", subtitle: "Switch between date formats, timestamps, and time zones", category: "converters", route: "#/tools/date-converter", icon: Calendar, status: "ready" },
  { id: "unit-converter", title: "Unit Converter", subtitle: "Convert length, mass, temperature, area, and volume", category: "converters", route: "#/tools/unit-converter", icon: Ruler, status: "ready" },
  { id: "byte-size-converter", title: "Byte Size", subtitle: "Convert SI/IEC storage units and estimate network transfer times", category: "converters", route: "#/tools/byte-size-converter", icon: HardDrive, status: "ready" },
  { id: "color-converter", title: "Color & Contrast", subtitle: "Convert HEX/RGB/HSL/CMYK, check WCAG contrast, palettes, and color blindness", category: "converters", route: "#/tools/color-converter", icon: Palette, status: "ready" },
  { id: "text-toolkit", title: "Text Toolkit", subtitle: "Delimiter, trimming, sorting, and case transforms", category: "text", route: "#/tools/text-toolkit", icon: Text, status: "ready" },
  { id: "case-converter", title: "Case Converter", subtitle: "Convert identifiers across camelCase, snake_case, kebab-case, PascalCase, and more", category: "text", route: "#/tools/case-converter", icon: WrapText, status: "ready" },
  { id: "list-comparer", title: "List / Set Comparer", subtitle: "Compute intersection, difference, union, and symmetric diff of two lists", category: "text", route: "#/tools/list-comparer", icon: ListChecks, status: "ready" },
  { id: "string-inspector", title: "String Inspector", subtitle: "Inspect length, bytes, lines, code points, and invisible characters", category: "text", route: "#/tools/string-inspector", icon: ScanText, status: "ready" },
  { id: "text-diff", title: "Text Diff", subtitle: "Compare two texts inline, side by side, or as a unified patch", category: "text", route: "#/tools/text-diff", icon: Diff, status: "ready" },
  { id: "regex-matching", title: "Regex Matching", subtitle: "Live highlighted matches, replacements, and interactive regex cheatsheet", category: "text", route: "#/tools/regex-matching", icon: Regex, status: "ready" },
  { id: "json-formatter", title: "JSON Workbench", subtitle: "Format, minify, JSONPath, tree explorer, JSON Schema, TS/Zod/Go/Pydantic/Rust", category: "formatters", route: "#/tools/json-formatter", icon: Braces, status: "ready" },
  { id: "sql-formatter", title: "SQL Formatter", subtitle: "Format SQL across PostgreSQL, MySQL, BigQuery, SQLite, and more", category: "formatters", route: "#/tools/sql-formatter", icon: Table2, status: "ready" },
  { id: "xml-formatter", title: "XML Formatter", subtitle: "Indent XML documents", category: "formatters", route: "#/tools/xml-formatter", icon: FileCode2, status: "ready" },
  { id: "web-formatter", title: "Web Formatter", subtitle: "Beautify or minify HTML, CSS, and JavaScript", category: "formatters", route: "#/tools/web-formatter", icon: Code2, status: "ready" },
  { id: "markdown-preview", title: "Markdown Preview", subtitle: "Render Markdown locally with copyable HTML output", category: "formatters", route: "#/tools/markdown-preview", icon: Eye, status: "ready" },
  { id: "html-preview", title: "HTML Preview", subtitle: "Render HTML in a sandboxed preview frame", category: "formatters", route: "#/tools/html-preview", icon: FileCode2, status: "ready" },
  { id: "svg-tools", title: "SVG Optimizer", subtitle: "Preview, optimize SVG markup, and export CSS Data URI or React JSX", category: "formatters", route: "#/tools/svg-tools", icon: Image, status: "ready" },
  { id: "image-tools", title: "Image Compressor", subtitle: "Resize, convert (PNG/JPEG/WebP), and compress images locally via Canvas", category: "formatters", route: "#/tools/image-tools", icon: ImageDown, status: "ready" },
  { id: "cron-job-parser", title: "Cron Job Parser", subtitle: "Build, explain, and preview next runs for cron expressions", category: "formatters", route: "#/tools/cron-job-parser", icon: Clock, status: "ready" },
  { id: "qr-coder", title: "QR Code", subtitle: "Encode and decode QR Codes", category: "encoders", route: "#/tools/qr-coder", icon: QrCode, status: "ready" },
  { id: "url-coder", title: "URL", subtitle: "Percent-encode and decode", category: "encoders", route: "#/tools/url-coder", icon: Link, status: "ready" },
  { id: "html-entities", title: "HTML Entities", subtitle: "Encode and decode HTML entities", category: "encoders", route: "#/tools/html-entities", icon: FileCode2, status: "ready" },
  { id: "backslash-escape", title: "Backslash Escape", subtitle: "Escape and unescape backslash sequences", category: "encoders", route: "#/tools/backslash-escape", icon: Code2, status: "ready" },
  { id: "hex-ascii", title: "Hex ⇄ ASCII", subtitle: "Convert text and byte-oriented hex strings", category: "encoders", route: "#/tools/hex-ascii", icon: Binary, status: "ready" },
  { id: "base64-coder", title: "Base64", subtitle: "Encode/decode text, files, and preview Base64 images", category: "encoders", route: "#/tools/base64-coder", icon: CaseSensitive, status: "ready" },
  { id: "gzip-coder", title: "Gzip / Deflate", subtitle: "Compress and decompress text payloads with native Web Streams", category: "encoders", route: "#/tools/gzip-coder", icon: Package, status: "ready" },
  { id: "aes-crypto", title: "AES-256-GCM", subtitle: "Encrypt and decrypt text locally with a passphrase via WebCrypto", category: "encoders", route: "#/tools/aes-crypto", icon: Lock, status: "ready" },
  { id: "jwt-decoder", title: "JWT", subtitle: "Inspect claims, check expiry, verify, and sign HMAC tokens", category: "encoders", route: "#/tools/jwt-decoder", icon: LockKeyhole, status: "ready" },
  { id: "certificate-decoder", title: "Certificate", subtitle: "Retrieve and decode PEM certificates", category: "encoders", route: "#/tools/certificate-decoder", icon: FileKey2, status: "ready" },
  { id: "hash-generator", title: "Hash", subtitle: "Compute MD5, CRC32, SHA digests, HMACs, and file checksums", category: "generators", route: "#/tools/hash-generator", icon: Hash, status: "ready" },
  { id: "uuid-generator", title: "UUID & ULID", subtitle: "Generate and inspect UUID v1/v4/v7, ULID, and NanoID values", category: "generators", route: "#/tools/uuid-generator", icon: Fingerprint, status: "ready" },
  { id: "random-string-generator", title: "Random String", subtitle: "Generate random strings, tokens, and fixture values", category: "generators", route: "#/tools/random-string-generator", icon: Shuffle, status: "ready" },
  { id: "password-generator", title: "Password & Strength", subtitle: "Generate secure passwords and analyze entropy & crack time locally", category: "generators", route: "#/tools/password-generator", icon: KeyRound, status: "ready" },
  { id: "ssh-key-generator", title: "SSH Key", subtitle: "Generate Ed25519 and RSA key pairs locally", category: "generators", route: "#/tools/ssh-key-generator", icon: FileKey2, status: "ready" },
  { id: "lorem-ipsum-generator", title: "Lorem Ipsum", subtitle: "Generate placeholder text", category: "generators", route: "#/tools/lorem-ipsum-generator", icon: Type, status: "ready" },
  { id: "dns-lookup", title: "DNS Lookup", subtitle: "Query records through DNS-over-HTTPS", category: "network", route: "#/tools/dns-lookup", icon: Network, status: "ready" },
  { id: "ip-lookup", title: "IP Geolocation", subtitle: "Check Geolocation and ISP info for any IP address", category: "network", route: "#/tools/ip-lookup", icon: MapPin, status: "ready" },
  { id: "url-parser-builder", title: "URL Parser & Builder", subtitle: "Parse, edit query params, and rebuild URLs", category: "network", route: "#/tools/url-parser-builder", icon: Link, status: "ready" },
  { id: "cidr-calculator", title: "CIDR / Subnet", subtitle: "Calculate IPv4 network masks, ranges, and host counts", category: "network", route: "#/tools/cidr-calculator", icon: Waypoints, status: "ready" },
  { id: "http-status-codes", title: "HTTP Status", subtitle: "HTTP status code reference", category: "network", route: "#/tools/http-status-codes", icon: FileText, status: "ready" },
  { id: "net-reference", title: "Ports & MIME", subtitle: "Searchable reference for well-known TCP/UDP ports and MIME types", category: "network", route: "#/tools/net-reference", icon: BookOpen, status: "ready" },
  { id: "cli-builder", title: "HTTP Request", subtitle: "Import cURL and generate curl, wget, Python, fetch, Axios, HTTPie, Go", category: "network", route: "#/tools/cli-builder", icon: Network, status: "ready" },
  { id: "cli-cheatsheet", title: "CLI Cheatsheet", subtitle: "Simplified man pages with click-to-copy command examples", category: "cli", route: "#/tools/cli-cheatsheet", icon: Terminal, status: "ready" },
  { id: "cli-command-builder", title: "CLI Builder", subtitle: "Visually compose git, rg, fd, find, grep, xargs, and kubectl commands", category: "cli", route: "#/tools/cli-command-builder", icon: SlidersHorizontal, status: "ready" },
  { id: "docker-compose-converter", title: "Docker ⇄ Compose", subtitle: "Convert docker run commands to compose.yaml and back", category: "cli", route: "#/tools/docker-compose-converter", icon: Package, status: "ready" },
  { id: "chmod-calculator", title: "Chmod Calculator", subtitle: "Convert Unix file permissions between octal, symbolic, and checkboxes", category: "cli", route: "#/tools/chmod-calculator", icon: ShieldCheck, status: "ready" },
];

export const toolById = new Map(tools.map((tool) => [tool.id, tool]));
