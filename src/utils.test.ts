import { describe, expect, it } from "vitest";
import {
  asciiToHex,
  backslashEscape,
  backslashUnescape,
  base64Decode,
  base64Encode,
  buildUrlFromParts,
  colorInfo,
  convertBase,
  convertUnit,
  crc32,
  csvToJson,
  dateFields,
  decodeJwt,
  describeCron,
  diffLineRows,
  diffText,
  diffTextChunks,
  diffUnified,
  digests,
  formatJson,
  formatWebCode,
  formatXml,
  generateCronExpression,
  generateNanoId,
  generateSshKeyPair,
  generateUlid,
  generateUuidV7,
  hexToAscii,
  hmacDigests,
  htmlEntityDecode,
  htmlEntityEncode,
  inspectJwt,
  inspectString,
  jsonToCsv,
  jsonToYaml,
  markdownToHtml,
  nextCronRuns,
  parseCertificateHost,
  parseCheatsheetMarkdown,
  parseUrl,
  parseUrlParts,
  password,
  randomStrings,
  regexInspect,
  safeSql,
  signJwtHmac,
  textToolkit,
  urlDecode,
  urlEncode,
  uuidList,
  verifyJwtHmac,
  yamlToJson,
} from "./utils";
import {
  buildHttpCommands,
  calculateCidr,
  chmodToOctal,
  chmodToSymbolic,
  detectInputTools,
  jsonToGoStruct,
  jsonToTypeScript,
  jsonToZod,
  parseChmodOctal,
  parseChmodSymbolic,
  parseCurlCommand,
  queryJsonPath,
} from "./utils-extra";
import {
  aesDecryptText,
  aesEncryptText,
  composeToDockerRun,
  compressText,
  convertAllCases,
  convertByteSize,
  decompressText,
  dockerRunToCompose,
  exportEnv,
  jsonToEnv,
  jsonToXml,
  processSvg,
  xmlToJson,
} from "./utils-tools";
import {
  analyzePassword,
  compareLists,
  executePipeline,
  generateColorShades,
  inspectId,
  jsonToJsonSchema,
  jsonToPydantic,
  jsonToRustSerde,
  jsonToToml,
  simulateColorBlindness,
  tomlToJson,
  wcagContrast,
} from "./utils-pro";

describe("formatJson", () => {
  it("pretty prints JSON", () => {
    expect(formatJson('{"b":2,"a":1}')).toEqual({ ok: true, value: '{\n  "b": 2,\n  "a": 1\n}' });
  });

  it("supports minify, custom indent, and key sorting", () => {
    expect(formatJson('{"b":2,"a":1}', { sortKeys: true, minify: true })).toEqual({
      ok: true,
      value: '{"a":1,"b":2}',
    });
    expect(formatJson('{"b":2,"a":1}', { indent: 4, sortKeys: true })).toEqual({
      ok: true,
      value: '{\n    "a": 1,\n    "b": 2\n}',
    });
  });

  it("accepts single-quoted keys and values", () => {
    expect(formatJson("{'name':'DevUtils','enabled':true}")).toEqual({
      ok: true,
      value: '{\n  "name": "DevUtils",\n  "enabled": true\n}',
    });
  });

  it("preserves apostrophes and double quotes inside single-quoted values", () => {
    const result = formatJson(String.raw`{'message':'It\'s "robust"'}`);
    expect(result).toEqual({
      ok: true,
      value: '{\n  "message": "It\'s \\"robust\\""\n}',
    });
  });

  it("returns an error for invalid JSON", () => {
    expect(formatJson("{").ok).toBe(false);
  });
});

describe("JSONPath and code generation", () => {
  const sample = '{"user":{"name":"Ada","age":36},"items":[{"id":1,"name":"One"},{"id":2,"name":"Two"}]}';

  it("queries JSONPath expressions", () => {
    expect(queryJsonPath(sample, "$.items[*].name")).toEqual({
      ok: true,
      value: '[\n  "One",\n  "Two"\n]',
    });
    expect(queryJsonPath(sample, "$..id")).toEqual({
      ok: true,
      value: "[\n  1,\n  2\n]",
    });
  });

  it("generates TypeScript, Zod, and Go types", () => {
    const ts = jsonToTypeScript(sample, "Payload");
    expect(ts.ok && ts.value).toContain("export interface Payload");
    const zod = jsonToZod(sample, "payloadSchema");
    expect(zod.ok && zod.value).toContain("z.object");
    const go = jsonToGoStruct(sample, "Payload");
    expect(go.ok && go.value).toContain("type Payload struct");
  });
});

describe("yaml and csv conversion", () => {
  it("round trips simple objects", () => {
    const yaml = jsonToYaml('{"name":"DevUtils"}');
    expect(yaml.ok).toBe(true);
    expect(yaml.ok && yaml.value).toContain("name: DevUtils");
    expect(yaml.ok && yamlToJson(yaml.value).ok).toBe(true);
  });

  it("converts JSON arrays to CSV", () => {
    const result = jsonToCsv('[{"name":"Ada","role":"engineer"},{"name":"Linus","role":"maintainer"}]');
    expect(result).toEqual({ ok: true, value: "name,role\nAda,engineer\nLinus,maintainer" });
  });

  it("parses quoted CSV into JSON", () => {
    const result = csvToJson('name,note\nAda,"hello, world"');
    expect(result.ok && result.value).toContain('"note": "hello, world"');
  });
});

describe("number base", () => {
  it("converts decimal to common bases", () => {
    expect(convertBase("255", 10)).toEqual({
      ok: true,
      value: { decimal: "255", hexadecimal: "FF", octal: "377", binary: "11111111" },
    });
  });

  it("handles hex 0b without stripping valid hex digits, negative prefixes, and rejects mismatched prefixes", () => {
    expect(convertBase("0b", 16)).toEqual({
      ok: true,
      value: { decimal: "11", hexadecimal: "B", octal: "13", binary: "1011" },
    });
    expect(convertBase("-0xFF", 16)).toEqual({
      ok: true,
      value: { decimal: "-255", hexadecimal: "-FF", octal: "-377", binary: "-11111111" },
    });
    expect(convertBase("0x10", 10).ok).toBe(false);
    expect(convertBase("102", 2).ok).toBe(false);
  });
});

describe("dates and units", () => {
  it("parses unix seconds, negative timestamps, and time zones", () => {
    const epoch = dateFields("0");
    expect(epoch.ok && epoch.value.iso).toBe("1970-01-01T00:00:00.000Z");

    const preEpoch = dateFields("-86400", { timeZone: "UTC" });
    expect(preEpoch.ok && preEpoch.value.iso).toBe("1969-12-31T00:00:00.000Z");
    expect(preEpoch.ok && preEpoch.value.zoned).toContain("1969");
  });

  it("converts units and rejects mismatched category units cleanly", () => {
    expect(convertUnit("1000", "length", "meters", "kilometers")).toEqual({ ok: true, value: "1" });
    expect(convertUnit("10", "mass", "meters", "kilograms").ok).toBe(false);
  });
});

describe("text utilities", () => {
  it("converts delimiters and case", () => {
    expect(
      textToolkit("a,b", {
        source: "comma",
        target: "newline",
        trim: false,
        collapse: false,
        casing: "upper",
        sort: false,
        unique: false,
        removeEmpty: false,
      })
    ).toBe("A\nB");
  });

  it("trims punctuation and handles multiple delimiters and empty removal", () => {
    expect(
      textToolkit("apple, banana,, cherry", {
        source: "comma",
        target: "newline",
        trim: true,
        collapse: false,
        casing: "none",
        sort: false,
        unique: false,
        removeEmpty: true,
      })
    ).toBe("apple\nbanana\ncherry");
  });

  it("inspects regex matches and supports empty replacement", () => {
    const result = regexInspect("(dev)", "i", "DevUtils", "$1-web");
    expect(result.ok && result.value.summary).toContain("Dev");

    const stripped = regexInspect("\\d+", "g", "a1b2c3", "", { replaceEnabled: true });
    expect(stripped.ok && stripped.value.replaced).toBe("abc");
  });

  it("diffs text chunks, split rows, unified patches, and bounds large inputs", () => {
    expect(diffText("macOS", "Web")).toContain("+Web");
    expect(diffUnified("line1\nmacOS", "line1\nWeb")).toContain("-macOS\n+Web");
    expect(diffLineRows("a\nb", "a\nc")).toHaveLength(2);
    expect(diffTextChunks("macOS", "Web")).toEqual([
      { type: "delete", value: "macOS" },
      { type: "insert", value: "Web" },
    ]);
    expect(diffTextChunks("colour \n", "color\n")).toEqual([
      { type: "match", value: "colo" },
      { type: "delete", value: "u" },
      { type: "match", value: "r" },
      { type: "delete", value: " " },
      { type: "match", value: "\n" },
    ]);
    // Large input does not blow up
    const bigLeft = "hello world\n".repeat(300);
    const bigRight = "hello web\n".repeat(300);
    expect(diffTextChunks(bigLeft, bigRight).length).toBeGreaterThan(0);
  });
});

describe("formatters and encoders", () => {
  it("formats xml and sql dialects", () => {
    expect(formatXml("<root><item>1</item></root>").ok).toBe(true);
    const pg = safeSql("select id from users where active = true", "postgresql");
    expect(pg.ok && pg.value).toContain("SELECT");
  });

  it("describes cron in English and Chinese and calculates next runs", () => {
    const enDesc = describeCron("*/5 * * * *", "en");
    expect(enDesc.ok && enDesc.value).toContain("Every 5 minutes");

    const zhDesc = describeCron("*/5 * * * *", "zh-CN");
    expect(zhDesc.ok && zhDesc.value).toContain("5");

    const runs = nextCronRuns("0 9 * * 1-5", 3, new Date("2026-01-05T08:00:00"));
    expect(runs.ok && runs.value).toHaveLength(3);
  });

  it("generates valid cron expressions", () => {
    const result = generateCronExpression({
      frequency: "weekly",
      interval: 15,
      minute: 30,
      hour: 9,
      dayOfMonth: 1,
      dayOfWeek: 1,
    });
    expect(result).toEqual({ ok: true, value: "30 9 * * 1" });

    const dailyWeekday = generateCronExpression({
      frequency: "daily",
      dailyType: "weekday",
      minute: 30,
      hour: 14,
    });
    expect(dailyWeekday).toEqual({ ok: true, value: "30 14 * * 1-5" });
  });

  it("encodes and decodes URL, HTML entities, Backslash (case-sensitive), Hex, Base64", () => {
    expect(urlDecode(urlEncode("a b"))).toEqual({ ok: true, value: "a b" });

    const encodedHtml = htmlEntityEncode('<span title="A&B">');
    expect(htmlEntityDecode(encodedHtml)).toEqual({ ok: true, value: '<span title="A&B">' });

    const escaped = backslashEscape('line\n"quoted"');
    expect(backslashUnescape(escaped)).toEqual({ ok: true, value: 'line\n"quoted"' });
    // Uppercase \N must not throw NaN error
    expect(backslashUnescape(String.raw`\N\R\T`)).toEqual({ ok: true, value: String.raw`\N\R\T` });

    expect(hexToAscii(asciiToHex("Dev"))).toEqual({ ok: true, value: "Dev" });

    const b64 = base64Encode("你好 DevUtils");
    expect(base64Decode(b64)).toEqual({ ok: true, value: "你好 DevUtils" });

    const encodedSafe = base64Encode("hello??>><<", "-_");
    expect(encodedSafe).not.toContain("+");
    expect(encodedSafe).not.toContain("/");
    expect(base64Decode(encodedSafe.replace(/=+$/, ""), "-_")).toEqual({ ok: true, value: "hello??>><<" });
  });

  it("decodes UTF-8 JWT payloads, inspects expiry, and signs/verifies HS256", async () => {
    const signed = await signJwtHmac('{"sub":"123","name":"你好世界","exp":4102444800}', "top-secret", "HS256");
    expect(signed.ok).toBe(true);
    if (signed.ok) {
      const inspected = inspectJwt(signed.value);
      expect(inspected.ok && inspected.value.payload.name).toBe("你好世界");
      expect(inspected.ok && inspected.value.timing.status).toBe("valid");

      const valid = await verifyJwtHmac(signed.value, "top-secret");
      expect(valid).toEqual({ ok: true, value: true });

      const invalid = await verifyJwtHmac(signed.value, "wrong-secret");
      expect(invalid).toEqual({ ok: true, value: false });
    }

    const legacy = decodeJwt("eyJhbGciOiJub25lIn0.eyJzdWIiOiIxMjMifQ.");
    expect(legacy.ok && legacy.value).toContain('"sub": "123"');
  });
});

describe("web utilities and generators", () => {
  it("preserves URLs inside JS strings when minifying", () => {
    const js = 'const api = "https://example.com/v1"; // trailing comment\nconsole.log(api);';
    const minified = formatWebCode(js, "javascript", "minify");
    expect(minified.ok && minified.value).toContain('"https://example.com/v1"');
    expect(minified.ok && minified.value).not.toContain("trailing comment");
  });

  it("renders markdown including code fences and tables", () => {
    const html = markdownToHtml("# Title\n\n```js\nconst x = 1;\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |");
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain('<code class="language-js">');
    expect(html).toContain("<table>");
  });

  it("computes MD5, CRC32, SHA, and HMAC digests", async () => {
    const res = await digests("hello");
    expect(res.MD5).toBe("5d41402abc4b2a76b9719d911017c592");
    expect(res.CRC32).toBe(crc32(new TextEncoder().encode("hello")));
    expect(res["SHA-256"]).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");

    const hmac = await hmacDigests("hello", "secret");
    expect(hmac["HMAC-SHA-256"]).toHaveLength(64);
  });

  it("generates UUID v4, UUID v7, ULID, NanoID, and guaranteed-set passwords", () => {
    expect(generateUuidV7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(generateUlid()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(generateNanoId(21)).toHaveLength(21);
    expect(uuidList(3, false, "ulid").split("\n")).toHaveLength(3);

    const pwd = password(12, { lower: true, upper: true, digits: true, symbols: true });
    expect(pwd.ok).toBe(true);
    if (pwd.ok) {
      expect(pwd.value).toMatch(/[a-z]/);
      expect(pwd.value).toMatch(/[A-Z]/);
      expect(pwd.value).toMatch(/[0-9]/);
    }

    const rand = randomStrings(12, 3, "ab");
    expect(rand.ok && rand.value.split("\n")).toHaveLength(3);
  });

  it("parses and rebuilds URLs and extracts certificate hostnames", () => {
    expect(parseUrl("https://example.com/path?q=1").ok).toBe(true);
    const parts = parseUrlParts("https://example.com:8443/docs?a=1&b=2#sec");
    expect(parts.ok).toBe(true);
    if (parts.ok) {
      const rebuilt = buildUrlFromParts({ ...parts.value, params: [...parts.value.params, { key: "c", value: "3" }] });
      expect(rebuilt).toEqual({ ok: true, value: "https://example.com:8443/docs?a=1&b=2&c=3#sec" });
    }
    expect(parseCertificateHost("https://example.com:8443/login", 443)).toEqual({ host: "example.com", port: 8443 });
  });

  it("calculates CIDR subnets and chmod permissions", () => {
    const cidr = calculateCidr("192.168.1.42/24");
    expect(cidr.ok).toBe(true);
    if (cidr.ok) {
      expect(cidr.value.networkAddress).toBe("192.168.1.0");
      expect(cidr.value.broadcastAddress).toBe("192.168.1.255");
      expect(cidr.value.usableHosts).toBe(254);
    }

    const parsedOctal = parseChmodOctal("755");
    expect(parsedOctal.ok).toBe(true);
    if (parsedOctal.ok) {
      expect(chmodToSymbolic(parsedOctal.value)).toBe("rwxr-xr-x");
      expect(chmodToOctal(parsedOctal.value)).toBe("755");
    }
    const parsedSym = parseChmodSymbolic("rwsr-xr-t");
    expect(parsedSym.ok && chmodToOctal(parsedSym.value)).toBe("5755");
  });

  it("imports cURL commands and builds HTTP targets", () => {
    const parsed = parseCurlCommand(
      `curl -X POST 'https://api.example.com/v1/items' -H 'Authorization: Bearer tok' -u 'alice:p:w' -d '{"a":1}' -L`
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.method).toBe("POST");
      expect(parsed.value.auth).toBe("alice:p:w");
      const built = buildHttpCommands(parsed.value);
      expect(built.requests).toContain('auth=("alice", "p:w")');
      expect(built.fetch).toContain("fetch(");
      expect(built.axios).toContain("axios(");
      expect(built.httpie).toContain("http --follow");
      expect(built.go).toContain("http.NewRequest");
    }
  });

  it("auto-detects developer snippets and parses cheatsheets", () => {
    expect(detectInputTools('{"a":1}')[0]?.toolId).toBe("json-formatter");
    expect(detectInputTools("192.168.0.1/24")[0]?.toolId).toBe("cidr-calculator");
    expect(detectInputTools("curl https://example.com")[0]?.toolId).toBe("cli-builder");
    expect(detectInputTools("rwxr-xr-x")[0]?.toolId).toBe("chmod-calculator");
    expect(detectInputTools("#45f0d1")[0]?.toolId).toBe("color-converter");

    const sheet = parseCheatsheetMarkdown("# tar\n\n> Archiving utility.\n> More information: <https://example.com>.\n\n- Extract:\n\n`tar -xf {{file.tar}}`");
    expect(sheet.title).toBe("tar");
    expect(sheet.examples).toHaveLength(1);
    expect(sheet.moreInfo).toBe("https://example.com");
  });

  it("inspects strings and colors", () => {
    expect(inspectString("a\nb")).toContain("Lines: 2");
    const color = colorInfo("#45f0d1");
    expect(color.ok && color.value.output).toContain("RGB: rgb(69, 240, 209)");
  });
});

describe("generateSshKeyPair", () => {
  it("generates Ed25519 keys", async () => {
    const result = await generateSshKeyPair({ algorithm: "ed25519", comment: "test@example.com" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.publicKey).toContain("ssh-ed25519");
      expect(result.value.publicKey).toContain("test@example.com");
      expect(result.value.privateKey).toContain("-----BEGIN OPENSSH PRIVATE KEY-----");
    }
  });

  it("generates RSA keys", async () => {
    const result = await generateSshKeyPair({ algorithm: "rsa", bits: 2048, comment: "test-rsa@example.com" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.publicKey).toContain("ssh-rsa");
      expect(result.value.publicKey).toContain("test-rsa@example.com");
      expect(result.value.privateKey).toContain("-----BEGIN RSA PRIVATE KEY-----");
    }
  });
});

describe("additional developer tools", () => {
  it("converts identifiers across all naming cases", () => {
    const res = convertAllCases("getUserProfileById");
    expect(res.snake_case).toBe("get_user_profile_by_id");
    expect(res["kebab-case"]).toBe("get-user-profile-by-id");
    expect(res.SCREAMING_SNAKE_CASE).toBe("GET_USER_PROFILE_BY_ID");
    expect(res.PascalCase).toBe("GetUserProfileById");
    expect(res["dot.case"]).toBe("get.user.profile.by.id");
  });

  it("converts .env files to JSON, K8s Secret, masked .env, and back from JSON", () => {
    const env = '# comment\nPORT=8080\nAPI_KEY="sk_live_secret_1234"';
    const asJson = exportEnv(env, "json");
    expect(asJson.ok && JSON.parse(asJson.value)).toEqual({ PORT: "8080", API_KEY: "sk_live_secret_1234" });

    const masked = exportEnv(env, "masked");
    expect(masked.ok && masked.value).toContain("API_KEY=sk••••34");
    expect(masked.ok && masked.value).not.toContain("secret");

    const k8s = exportEnv(env, "k8s-secret", "my-sec");
    expect(k8s.ok && k8s.value).toContain("kind: Secret");

    const back = jsonToEnv('{"PORT":8080,"NOTE":"hello world"}');
    expect(back).toEqual({ ok: true, value: 'PORT=8080\nNOTE="hello world"' });
  });

  it("converts byte sizes across SI/IEC and calculates transfer times", () => {
    const res = convertByteSize("1", "GiB");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.iec.MiB).toBe("1024");
      expect(res.value.transfers.length).toBeGreaterThan(0);
    }
  });

  it("round-trips JSON <-> XML", () => {
    const xml = jsonToXml('{"app":{"@version":"2","name":"DevUtils","active":true}}');
    expect(xml.ok && xml.value).toContain('<app version="2">');
    if (xml.ok) {
      const json = xmlToJson(xml.value);
      expect(json.ok && JSON.parse(json.value)).toEqual({
        app: { "@version": "2", name: "DevUtils", active: true },
      });
    }
  });

  it("compresses and decompresses text with gzip and deflate", async () => {
    const sample = "DevUtils Web compression test ".repeat(10);
    const compressed = await compressText(sample, "gzip", "base64");
    expect(compressed.ok).toBe(true);
    if (compressed.ok) {
      expect(compressed.value.compressedBytes).toBeLessThan(compressed.value.originalBytes);
      const decompressed = await decompressText(compressed.value.encoded, "gzip", "base64");
      expect(decompressed.ok && decompressed.value.text).toBe(sample);
    }
  });

  it("encrypts and decrypts text locally with AES-256-GCM", async () => {
    const encrypted = await aesEncryptText("Top Secret 秘密", "strong-passphrase");
    expect(encrypted.ok).toBe(true);
    if (encrypted.ok) {
      expect(encrypted.value.startsWith("devutils-aes-v1:")).toBe(true);
      const decrypted = await aesDecryptText(encrypted.value, "strong-passphrase");
      expect(decrypted).toEqual({ ok: true, value: "Top Secret 秘密" });
      const wrong = await aesDecryptText(encrypted.value, "wrong-passphrase");
      expect(wrong.ok).toBe(false);
    }
  });

  it("converts docker run <-> compose.yaml", () => {
    const compose = dockerRunToCompose("docker run -d --name api -p 3000:3000 -e NODE_ENV=prod -v ./data:/data node:22-alpine");
    expect(compose.ok).toBe(true);
    if (compose.ok) {
      expect(compose.value).toContain("image: node:22-alpine");
      expect(compose.value).toContain("3000:3000");
      const back = composeToDockerRun(compose.value);
      expect(back.ok && back.value).toContain("docker run -d");
      expect(back.ok && back.value).toContain("node:22-alpine");
    }
  });

  it("optimizes SVG and converts to Data URI and React JSX", () => {
    const res = processSvg('<!-- c --><svg viewBox="0 0 24 24" stroke-width="2" class="icon"><path d="M0 0h24" /></svg>', "TestIcon");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.optimized).not.toContain("<!-- c -->");
      expect(res.value.dataUri).toContain("data:image/svg+xml,");
      expect(res.value.jsx).toContain("strokeWidth=");
      expect(res.value.jsx).toContain("className=");
      expect(res.value.jsx).toContain("export function TestIcon");
    }
  });

  it("auto-detects new tool inputs", () => {
    expect(detectInputTools("docker run -p 80:80 nginx")[0]?.toolId).toBe("docker-compose-converter");
    expect(detectInputTools('<svg viewBox="0 0 10 10"></svg>')[0]?.toolId).toBe("svg-tools");
    expect(detectInputTools("PORT=3000\nNODE_ENV=dev")[0]?.toolId).toBe("env-converter");
    expect(detectInputTools("devutils-aes-v1:AAAA")[0]?.toolId).toBe("aes-crypto");
    expect(detectInputTools("[package]\nname = \"demo\"")[0]?.toolId).toBe("json-toml");
  });
});

describe("pro local-first tools", () => {
  it("round-trips JSON <-> TOML", () => {
    const toml = jsonToToml('{"package":{"name":"devutils","version":"1.0.0","enabled":true},"ports":[80,443]}');
    expect(toml.ok).toBe(true);
    if (toml.ok) {
      expect(toml.value).toContain("[package]");
      const back = tomlToJson(toml.value);
      expect(back.ok && JSON.parse(back.value)).toEqual({
        package: { name: "devutils", version: "1.0.0", enabled: true },
        ports: [80, 443],
      });
    }
  });

  it("compares two lists with set operations", () => {
    const res = compareLists("a\nb\nc", "b\nc\nd", { sort: true });
    expect(res.intersection).toEqual(["b", "c"]);
    expect(res.onlyLeft).toEqual(["a"]);
    expect(res.onlyRight).toEqual(["d"]);
    expect(res.union).toEqual(["a", "b", "c", "d"]);
    expect(res.symmetricDiff).toEqual(["a", "d"]);
  });

  it("inspects UUID v7 and ULID timestamps", () => {
    const v7 = generateUuidV7();
    const infoV7 = inspectId(v7);
    expect(infoV7.ok && infoV7.value.type).toBe("UUID v7");
    expect(infoV7.ok && typeof infoV7.value.timestampIso).toBe("string");

    const ulid = generateUlid();
    const infoUlid = inspectId(ulid);
    expect(infoUlid.ok && infoUlid.value.type).toBe("ULID");
    expect(infoUlid.ok && typeof infoUlid.value.timestampIso).toBe("string");
  });

  it("analyzes password strength and entropy", () => {
    const weak = analyzePassword("123456");
    expect(weak.score).toBe("Very Weak");
    const strong = analyzePassword("Correct-Horse-Battery-99!#");
    expect(strong.score).toBe("Very Strong");
    expect(strong.entropyBits).toBeGreaterThan(100);
  });

  it("computes WCAG 2.1 contrast, shades, and color blindness", () => {
    const contrast = wcagContrast("#FFFFFF", "#000000");
    expect(contrast).toEqual({
      ok: true,
      value: { ratio: 21, aaNormal: true, aaLarge: true, aaaNormal: true, aaaLarge: true },
    });
    expect(generateColorShades("#45f0d1")).toHaveLength(11);
    expect(simulateColorBlindness("#45f0d1")).toHaveLength(4);
  });

  it("generates JSON Schema, Pydantic, and Rust Serde models", () => {
    const sample = '{"user_name":"Ada","age":36,"active":true}';
    const schema = jsonToJsonSchema(sample, "User");
    expect(schema.ok && schema.value).toContain("json-schema.org/draft/2020-12/schema");
    const py = jsonToPydantic(sample, "User");
    expect(py.ok && py.value).toContain("class User(BaseModel):");
    const rust = jsonToRustSerde(sample, "User");
    expect(rust.ok && rust.value).toContain("pub struct User");
  });

  it("executes multi-step CyberChef-style data pipelines", async () => {
    const encoded = encodeURIComponent(base64Encode('{"a":1,"b":2}'));
    const res = await executePipeline(encoded, [
      { id: "1", op: "url-decode", enabled: true },
      { id: "2", op: "base64-decode", enabled: true },
      { id: "3", op: "json-path", arg: "$.b", enabled: true },
    ]);
    expect(res.final).toEqual({ ok: true, value: "2" });
    expect(res.trace).toHaveLength(3);
  });
});
