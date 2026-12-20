import yaml from "js-yaml";
import JSON5 from "json5";
import forge from "node-forge";
import { format as formatSql, type SqlLanguage } from "sql-formatter";
import cronstrue from "cronstrue/i18n";

export type Result<T> = { ok: true; value: T; warning?: string } | { ok: false; error: string };

export const emptyOk = <T>(value: T): Result<T> => ({ ok: true, value });

export interface JsonFormatOptions {
  indent?: number | "\t";
  minify?: boolean;
  sortKeys?: boolean;
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort((a, b) => a.localeCompare(b))
        .map((key) => [key, sortKeysDeep((value as Record<string, unknown>)[key])])
    );
  }
  return value;
}

export function formatJson(input: string, options: JsonFormatOptions = {}): Result<string> {
  const trimmed = input.trim();
  if (!trimmed) return emptyOk("");
  try {
    let parsed: unknown = JSON5.parse(trimmed);
    if (options.sortKeys) parsed = sortKeysDeep(parsed);
    const space = options.minify ? undefined : (options.indent ?? 2);
    return { ok: true, value: JSON.stringify(parsed, null, space) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

export function jsonToYaml(input: string): Result<string> {
  const formatted = formatJson(input);
  if (!formatted.ok) return formatted;
  if (!formatted.value) return emptyOk("");
  return { ok: true, value: yaml.dump(JSON.parse(formatted.value), { noRefs: true }) };
}

export function yamlToJson(input: string): Result<string> {
  if (!input.trim()) return emptyOk("");
  try {
    return { ok: true, value: JSON.stringify(yaml.load(input), null, 2) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid YAML." };
  }
}

export function jsonToCsv(input: string): Result<string> {
  const formatted = formatJson(input);
  if (!formatted.ok) return formatted;
  if (!formatted.value) return emptyOk("");
  const parsed = JSON.parse(formatted.value);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  if (!rows.every((row) => row && typeof row === "object" && !Array.isArray(row))) {
    return { ok: false, error: "JSON must be an object or an array of objects." };
  }

  const headers = [...new Set(rows.flatMap((row) => Object.keys(row as Record<string, unknown>)))];
  const escapeCell = (value: unknown) => {
    const raw =
      value === null || value === undefined
        ? ""
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
    return /[",\n\r]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
  };

  return {
    ok: true,
    value: [
      headers.map(escapeCell).join(","),
      ...rows.map((row) => headers.map((header) => escapeCell((row as Record<string, unknown>)[header])).join(",")),
    ].join("\n"),
  };
}

export function csvToJson(input: string): Result<string> {
  if (!input.trim()) return emptyOk("");
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];
    if (quoted) {
      if (char === '"' && next === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (quoted) return { ok: false, error: "CSV has an unterminated quoted field." };
  row.push(field);
  rows.push(row);
  const [headers, ...dataRows] = rows.filter((cells) => cells.some((cell) => cell.length > 0));
  if (!headers?.length) return emptyOk("[]");

  const objects = dataRows.map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])));
  return { ok: true, value: JSON.stringify(objects, null, 2) };
}

export function convertBase(value: string, fromBase: number): Result<Record<string, string>> {
  const cleaned = value.trim().replace(/[,_\s]/g, "");
  if (!cleaned) return emptyOk({ decimal: "", hexadecimal: "", octal: "", binary: "" });

  const sign = cleaned.startsWith("-") ? "-" : "";
  let digits = cleaned.replace(/^[+-]/, "");

  // Strip prefix only when it matches the source base (e.g. 0x for hex, 0b for bin, 0o for oct).
  if (fromBase === 16 && /^0x/i.test(digits)) {
    digits = digits.slice(2);
  } else if (fromBase === 2 && /^0b/i.test(digits)) {
    digits = digits.slice(2);
  } else if (fromBase === 8 && /^0o/i.test(digits)) {
    digits = digits.slice(2);
  }

  const pattern = new RegExp(`^[0-${Math.min(fromBase - 1, 9)}${fromBase === 16 ? "a-fA-F" : ""}]+$`);
  if (!digits || !pattern.test(digits)) {
    return { ok: false, error: `Invalid base-${fromBase} number.` };
  }

  const parsed = [...digits.toLowerCase()].reduce((total, char) => {
    const digit = Number.parseInt(char, 36);
    return total * BigInt(fromBase) + BigInt(digit);
  }, 0n);
  const number = sign ? -parsed : parsed;

  return {
    ok: true,
    value: {
      decimal: number.toString(10),
      hexadecimal: number.toString(16).toUpperCase(),
      octal: number.toString(8),
      binary: number.toString(2),
    },
  };
}

export function formatRelativeTime(date: Date, now: Date = new Date()): string {
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 5) return "just now";

  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ];

  for (const [unit, secondsPerUnit] of units) {
    if (abs >= secondsPerUnit) {
      const value = Math.round(diffSeconds / secondsPerUnit);
      if (typeof Intl !== "undefined" && typeof Intl.RelativeTimeFormat === "function") {
        return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(value, unit);
      }
      const label = Math.abs(value) === 1 ? unit : `${unit}s`;
      return value < 0 ? `${Math.abs(value)} ${label} ago` : `in ${value} ${label}`;
    }
  }
  return "just now";
}

export function dateFields(
  input: string,
  options?: { timeZone?: string; now?: Date }
): Result<Record<string, string>> {
  const trimmed = input.trim();
  let date: Date;

  if (!trimmed) {
    date = new Date();
  } else if (/^-?\d+$/.test(trimmed)) {
    const rawNum = Number(trimmed);
    const digitLen = trimmed.replace(/^-/, "").length;
    // 11+ digits (e.g. milliseconds) vs <= 10 digits (seconds)
    date = new Date(digitLen > 10 ? rawNum : rawNum * 1000);
  } else {
    date = new Date(trimmed);
  }

  if (Number.isNaN(date.getTime())) return { ok: false, error: "Invalid date or timestamp." };

  const result: Record<string, string> = {
    iso: date.toISOString(),
    unixSeconds: Math.floor(date.getTime() / 1000).toString(),
    unixMilliseconds: date.getTime().toString(),
    local: date.toLocaleString(),
    utc: date.toUTCString(),
    relative: formatRelativeTime(date, options?.now),
  };

  if (options?.timeZone) {
    try {
      result.timeZone = options.timeZone;
      result.zoned = new Intl.DateTimeFormat("en-US", {
        timeZone: options.timeZone,
        dateStyle: "full",
        timeStyle: "long",
      }).format(date);
    } catch {
      return { ok: false, error: `Invalid time zone: ${options.timeZone}` };
    }
  }

  return { ok: true, value: result };
}

const unitFactors = {
  length: { meters: 1, kilometers: 1000, centimeters: 0.01, millimeters: 0.001, miles: 1609.344, yards: 0.9144, feet: 0.3048, inches: 0.0254 },
  mass: { kilograms: 1, grams: 0.001, milligrams: 0.000001, metricTons: 1000, pounds: 0.45359237, ounces: 0.028349523125, stones: 6.35029318 },
  area: { squareMeters: 1, squareKilometers: 1_000_000, hectares: 10_000, acres: 4046.8564224, squareFeet: 0.09290304, squareInches: 0.00064516 },
  volume: { liters: 1, milliliters: 0.001, cubicMeters: 1000, gallons: 3.785411784, quarts: 0.946352946, pints: 0.473176473, cups: 0.2365882365, fluidOunces: 0.0295735295625 },
};
export type UnitCategory = keyof typeof unitFactors | "temperature";

export function unitNames(category: UnitCategory): string[] {
  return category === "temperature" ? ["celsius", "fahrenheit", "kelvin"] : Object.keys(unitFactors[category]);
}

export function convertUnit(value: string, category: UnitCategory, from: string, to: string): Result<string> {
  const number = Number(value);
  if (!Number.isFinite(number)) return { ok: false, error: "Enter a numeric value." };
  let converted: number;
  if (category === "temperature") {
    const valid = ["celsius", "fahrenheit", "kelvin"];
    if (!valid.includes(from) || !valid.includes(to)) {
      return { ok: false, error: "Select valid temperature units." };
    }
    const celsius = from === "celsius" ? number : from === "fahrenheit" ? (number - 32) * (5 / 9) : number - 273.15;
    converted = to === "celsius" ? celsius : to === "fahrenheit" ? celsius * (9 / 5) + 32 : celsius + 273.15;
  } else {
    const factors = unitFactors[category] as Record<string, number>;
    if (!(from in factors) || !(to in factors)) {
      return { ok: false, error: "Select valid units for this category." };
    }
    converted = (number * factors[from]) / factors[to];
  }
  return { ok: true, value: Number(converted.toPrecision(12)).toString() };
}

export function textToolkit(
  input: string,
  options: {
    source: string;
    target: string;
    trim: boolean;
    collapse: boolean;
    casing: string;
    sort: boolean;
    unique: boolean;
    removeEmpty: boolean;
  }
): string {
  const token = (name: string) => (name === "comma" ? "," : name === "space" ? " " : "\n");

  const sourceDelim = token(options.source);
  const targetDelim = token(options.target);

  const items = options.source === "newline" ? input.split(/\r?\n/) : input.split(sourceDelim);

  let processedItems = items.map((item) => {
    let result = item;

    if (options.trim) {
      result = result.replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, "");
    }

    if (options.casing === "upper") {
      result = result.toUpperCase();
    } else if (options.casing === "lower") {
      result = result.toLowerCase();
    }

    return result;
  });

  if (options.removeEmpty) {
    processedItems = processedItems.filter((item) => item !== "");
  }

  if (options.unique) {
    processedItems = [...new Set(processedItems)];
  }

  if (options.sort) {
    processedItems = processedItems.sort((a, b) => a.localeCompare(b));
  }

  let output = processedItems.join(targetDelim);

  if (options.collapse) {
    output = output.replace(/([\p{P}])\1+/gu, "$1");
  }

  return output;
}

export function regexInspect(
  pattern: string,
  flags: string,
  input: string,
  replacement: string,
  options?: { replaceEnabled?: boolean }
): Result<{ summary: string; replaced: string; matchCount: number }> {
  if (!pattern) {
    return { ok: true, value: { summary: "No matches.", replaced: "", matchCount: 0 } };
  }
  try {
    const cleanFlags = [...new Set(flags.replace(/[^dgimsuvy]/g, ""))].join("");
    const inspectFlags = cleanFlags.includes("g") ? cleanFlags : `${cleanFlags}g`;
    const inspectRegex = new RegExp(pattern, inspectFlags);
    const replaceRegex = new RegExp(pattern, cleanFlags);

    const matches: RegExpExecArray[] = [];
    const MAX_MATCHES = 1000;
    let match: RegExpExecArray | null;
    while ((match = inspectRegex.exec(input)) !== null) {
      matches.push(match);
      if (matches.length >= MAX_MATCHES) break;
      if (match[0] === "") {
        inspectRegex.lastIndex += 1;
        if (inspectRegex.lastIndex > input.length) break;
      }
    }

    const summary = matches
      .map((m, index) => `${index + 1}. ${JSON.stringify(m[0])} @ ${m.index}${m.length > 1 ? ` groups: ${m.slice(1).join(", ")}` : ""}`)
      .join("\n");
    const shouldReplace = options?.replaceEnabled ?? replacement.length > 0;
    const replaced = shouldReplace ? input.replace(replaceRegex, replacement) : "";

    return {
      ok: true,
      value: {
        summary: summary
          ? matches.length >= MAX_MATCHES
            ? `${summary}\n... (truncated at ${MAX_MATCHES} matches)`
            : summary
          : "No matches.",
        replaced,
        matchCount: matches.length,
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid regular expression." };
  }
}

export function formatXml(input: string): Result<string> {
  if (!input.trim()) return emptyOk("");
  const parser = new DOMParser();
  const doc = parser.parseFromString(input, "application/xml");
  if (doc.querySelector("parsererror")) return { ok: false, error: "Invalid XML." };
  const raw = new XMLSerializer().serializeToString(doc);
  let indent = "";
  return {
    ok: true,
    value: raw
      .replace(/(>)(<)(\/*)/g, "$1\n$2$3")
      .split("\n")
      .map((line) => {
        if (/^<\/.+>/.test(line)) indent = indent.slice(2);
        const out = indent + line;
        if (/^<[^!?/].*[^/]?>$/.test(line) && !line.includes("</")) indent += "  ";
        return out;
      })
      .join("\n"),
  };
}

export const sqlDialects: Array<{ value: SqlLanguage; label: string }> = [
  { value: "sql", label: "Standard SQL" },
  { value: "postgresql", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL" },
  { value: "sqlite", label: "SQLite" },
  { value: "bigquery", label: "BigQuery" },
  { value: "snowflake", label: "Snowflake" },
  { value: "tsql", label: "T-SQL (SQL Server)" },
  { value: "plsql", label: "PL/SQL (Oracle)" },
  { value: "mariadb", label: "MariaDB" },
  { value: "spark", label: "Spark SQL" },
];

export function safeSql(input: string, language: SqlLanguage = "sql"): Result<string> {
  if (!input.trim()) return emptyOk("");
  try {
    return { ok: true, value: formatSql(input, { language, keywordCase: "upper" }) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid SQL." };
  }
}

export function describeCron(input: string, locale: string = "en"): Result<string> {
  if (!input.trim()) return emptyOk("");
  try {
    const cronLocale = locale.toLowerCase().startsWith("zh") ? "zh_CN" : "en";
    return { ok: true, value: cronstrue.toString(input, { locale: cronLocale }) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid cron expression." };
  }
}

const CRON_MONTH_MAP: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

const CRON_DOW_MAP: Record<string, number> = {
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

function parseCronField(
  raw: string,
  min: number,
  max: number,
  aliases?: Record<string, number>,
  normalizeSevenToZero = false
): Set<number> | null {
  const field = raw.trim().toUpperCase();
  if (!field) return null;
  const result = new Set<number>();

  const parseValue = (token: string): number | null => {
    if (aliases && token in aliases) return aliases[token];
    if (!/^\d+$/.test(token)) return null;
    const num = Number(token);
    if (normalizeSevenToZero && num === 7) return 0;
    if (num < min || num > max) return null;
    return num;
  };

  for (const part of field.split(",")) {
    const [rangePart, stepPart] = part.split("/");
    if (part.split("/").length > 2) return null;

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) < 1) return null;
      step = Number(stepPart);
    }

    if (rangePart === "*" || rangePart === "?") {
      for (let v = min; v <= max; v += step) result.add(v);
    } else if (rangePart.includes("-")) {
      const [startStr, endStr] = rangePart.split("-");
      const start = parseValue(startStr);
      let end = parseValue(endStr);
      if (start === null || end === null) return null;
      if (normalizeSevenToZero && endStr === "7") end = 6;
      if (start <= end) {
        for (let v = start; v <= end; v += step) result.add(v);
      } else {
        // Wrap-around (e.g., FRI-MON)
        for (let v = start; v <= max; v += step) result.add(v);
        for (let v = min; v <= end; v += step) result.add(v);
      }
    } else {
      const val = parseValue(rangePart);
      if (val === null) return null;
      if (stepPart !== undefined) {
        for (let v = val; v <= max; v += step) result.add(v);
      } else {
        result.add(val);
      }
    }
  }

  return result.size > 0 ? result : null;
}

export function nextCronRuns(expr: string, count = 8, fromDate: Date = new Date()): Result<Date[]> {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5 && parts.length !== 6) {
    return { ok: false, error: "Expected a 5-field (or 6-field) cron expression." };
  }

  const [minStr, hourStr, domStr, monStr, dowStr] = parts.length === 6 ? parts.slice(1) : parts;

  const minutes = parseCronField(minStr, 0, 59);
  const hours = parseCronField(hourStr, 0, 23);
  const doms = parseCronField(domStr, 1, 31);
  const months = parseCronField(monStr, 1, 12, CRON_MONTH_MAP);
  const dows = parseCronField(dowStr, 0, 6, CRON_DOW_MAP, true);

  if (!minutes || !hours || !doms || !months || !dows) {
    return { ok: false, error: "Unable to calculate next run times for this expression." };
  }

  const domWildcard = domStr === "*" || domStr === "?";
  const dowWildcard = dowStr === "*" || dowStr === "?";

  const runs: Date[] = [];
  const cursor = new Date(fromDate.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);

  const maxYear = cursor.getFullYear() + 5;
  let iterations = 0;

  while (runs.length < count && cursor.getFullYear() <= maxYear && iterations < 500_000) {
    iterations += 1;

    if (!months.has(cursor.getMonth() + 1)) {
      cursor.setMonth(cursor.getMonth() + 1, 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    const domMatch = doms.has(cursor.getDate());
    const dowMatch = dows.has(cursor.getDay());
    const dayMatches =
      domWildcard && dowWildcard
        ? true
        : domWildcard
          ? dowMatch
          : dowWildcard
            ? domMatch
            : domMatch || dowMatch;

    if (!dayMatches) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    if (!hours.has(cursor.getHours())) {
      cursor.setHours(cursor.getHours() + 1, 0, 0, 0);
      continue;
    }

    if (!minutes.has(cursor.getMinutes())) {
      cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
      continue;
    }

    runs.push(new Date(cursor.getTime()));
    cursor.setMinutes(cursor.getMinutes() + 1, 0, 0);
  }

  return { ok: true, value: runs };
}

export type CronFrequency = "minutes" | "hourly" | "daily" | "weekly" | "monthly" | "yearly";

export interface CronScheduleConfig {
  frequency: CronFrequency;
  interval?: number;
  minute?: number;
  hour?: number;
  dayOfMonth?: number;
  daysOfWeek?: number[];
  dayOfWeek?: number;
  month?: number;
  dailyType?: "everyDay" | "everyXDays" | "weekday";
  hourlyType?: "everyHour" | "everyXHours";
  monthlyType?: "everyMonth" | "everyXMonths";
}

function inRange(value: number, min: number, max: number, label: string): Result<number> {
  if (!Number.isInteger(value) || value < min || value > max) {
    return { ok: false, error: `${label} must be between ${min} and ${max}.` };
  }
  return { ok: true, value };
}

export function generateCronExpression(config: CronScheduleConfig): Result<string> {
  const minuteVal = config.minute !== undefined ? config.minute : 0;
  const hourVal = config.hour !== undefined ? config.hour : 0;
  const dayOfMonthVal = config.dayOfMonth !== undefined ? config.dayOfMonth : 1;
  const monthVal = config.month !== undefined ? config.month : 1;
  const intervalVal = config.interval !== undefined ? config.interval : 1;

  let daysOfWeekVal = config.daysOfWeek;
  if (!daysOfWeekVal && config.dayOfWeek !== undefined) {
    daysOfWeekVal = [config.dayOfWeek];
  }
  if (!daysOfWeekVal) {
    daysOfWeekVal = [1];
  }

  const hourlyType = config.hourlyType || "everyHour";
  const dailyType = config.dailyType || "everyDay";
  const monthlyType = config.monthlyType || "everyMonth";

  switch (config.frequency) {
    case "minutes": {
      const interval = inRange(intervalVal, 1, 59, "Minute interval");
      if (!interval.ok) return interval;
      return { ok: true, value: `*/${interval.value} * * * *` };
    }
    case "hourly": {
      const minute = inRange(minuteVal, 0, 59, "Minute");
      if (!minute.ok) return minute;
      if (hourlyType === "everyXHours") {
        const interval = inRange(intervalVal, 1, 23, "Hour interval");
        if (!interval.ok) return interval;
        return { ok: true, value: `${minute.value} */${interval.value} * * *` };
      }
      return { ok: true, value: `${minute.value} * * * *` };
    }
    case "daily": {
      const minute = inRange(minuteVal, 0, 59, "Minute");
      if (!minute.ok) return minute;
      const hour = inRange(hourVal, 0, 23, "Hour");
      if (!hour.ok) return hour;

      if (dailyType === "everyXDays") {
        const interval = inRange(intervalVal, 1, 30, "Day interval");
        if (!interval.ok) return interval;
        return { ok: true, value: `${minute.value} ${hour.value} */${interval.value} * *` };
      } else if (dailyType === "weekday") {
        return { ok: true, value: `${minute.value} ${hour.value} * * 1-5` };
      }
      return { ok: true, value: `${minute.value} ${hour.value} * * *` };
    }
    case "weekly": {
      const minute = inRange(minuteVal, 0, 59, "Minute");
      if (!minute.ok) return minute;
      const hour = inRange(hourVal, 0, 23, "Hour");
      if (!hour.ok) return hour;

      if (daysOfWeekVal.length === 0) {
        return { ok: false, error: "At least one weekday must be selected." };
      }
      for (const day of daysOfWeekVal) {
        const d = inRange(day, 0, 6, "Day of week");
        if (!d.ok) return d;
      }
      return { ok: true, value: `${minute.value} ${hour.value} * * ${daysOfWeekVal.join(",")}` };
    }
    case "monthly": {
      const minute = inRange(minuteVal, 0, 59, "Minute");
      if (!minute.ok) return minute;
      const hour = inRange(hourVal, 0, 23, "Hour");
      if (!hour.ok) return hour;
      const dayOfMonth = inRange(dayOfMonthVal, 1, 31, "Day of month");
      if (!dayOfMonth.ok) return dayOfMonth;

      if (monthlyType === "everyXMonths") {
        const interval = inRange(intervalVal, 1, 11, "Month interval");
        if (!interval.ok) return interval;
        return { ok: true, value: `${minute.value} ${hour.value} ${dayOfMonth.value} */${interval.value} *` };
      }
      return { ok: true, value: `${minute.value} ${hour.value} ${dayOfMonth.value} * *` };
    }
    case "yearly": {
      const minute = inRange(minuteVal, 0, 59, "Minute");
      if (!minute.ok) return minute;
      const hour = inRange(hourVal, 0, 23, "Hour");
      if (!hour.ok) return hour;
      const dayOfMonth = inRange(dayOfMonthVal, 1, 31, "Day of month");
      if (!dayOfMonth.ok) return dayOfMonth;
      const month = inRange(monthVal, 1, 12, "Month");
      if (!month.ok) return month;

      return { ok: true, value: `${minute.value} ${hour.value} ${dayOfMonth.value} ${month.value} *` };
    }
    default:
      return { ok: false, error: "Choose a valid schedule frequency." };
  }
}

export function urlEncode(input: string): string {
  return encodeURIComponent(input);
}

export function urlDecode(input: string): Result<string> {
  try {
    return { ok: true, value: decodeURIComponent(input) };
  } catch {
    return { ok: false, error: "Invalid percent-encoded input." };
  }
}

const entityMap: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const namedEntities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

export function htmlEntityEncode(input: string): string {
  return input.replace(/[&<>"']/g, (char) => entityMap[char]);
}

export function htmlEntityDecode(input: string): Result<string> {
  try {
    return {
      ok: true,
      value: input.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
        if (entity.startsWith("#x") || entity.startsWith("#X")) {
          return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
        }
        if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
        return namedEntities[entity.toLowerCase()] ?? match;
      }),
    };
  } catch {
    return { ok: false, error: "Invalid HTML entity sequence." };
  }
}

export function backslashEscape(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\f/g, "\\f")
    .replace(/\v/g, "\\v")
    .replace(/\0/g, "\\0")
    .replace(/"/g, '\\"');
}

export function backslashUnescape(input: string): Result<string> {
  try {
    return {
      ok: true,
      value: input.replace(/\\(u\{[\da-fA-F]+\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|[nrtfv0\\"'])/g, (_, sequence: string) => {
        if (sequence === "n") return "\n";
        if (sequence === "r") return "\r";
        if (sequence === "t") return "\t";
        if (sequence === "f") return "\f";
        if (sequence === "v") return "\v";
        if (sequence === "0") return "\0";
        if (sequence === "\\" || sequence === '"' || sequence === "'") return sequence;
        if (sequence.startsWith("x")) return String.fromCodePoint(Number.parseInt(sequence.slice(1), 16));
        if (sequence.startsWith("u{")) return String.fromCodePoint(Number.parseInt(sequence.slice(2, -1), 16));
        return String.fromCodePoint(Number.parseInt(sequence.slice(1), 16));
      }),
    };
  } catch {
    return { ok: false, error: "Invalid backslash escape sequence." };
  }
}

export function asciiToHex(input: string): string {
  return [...new TextEncoder().encode(input)].map((byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

export function hexToAscii(input: string): Result<string> {
  const compact = input.replace(/(?:0x|\\x)/gi, "").replace(/[\s,;:_-]/g, "");
  if (!compact) return emptyOk("");
  if (compact.length % 2 !== 0 || /[^\da-f]/i.test(compact)) {
    return { ok: false, error: "Enter an even-length hexadecimal byte string." };
  }
  const bytes = new Uint8Array(compact.match(/../g)!.map((pair) => Number.parseInt(pair, 16)));
  try {
    return { ok: true, value: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, error: "Hex bytes are not valid UTF-8 text." };
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64EncodeBytes(bytes: Uint8Array, altchars?: string): string {
  let encoded = bytesToBase64(bytes);
  if (altchars && altchars.length === 2 && altchars[0] !== altchars[1]) {
    encoded = encoded.replace(/[+/]/g, (ch) => (ch === "+" ? altchars[0] : altchars[1]));
  }
  return encoded;
}

export function base64Encode(input: string, altchars?: string): string {
  return base64EncodeBytes(new TextEncoder().encode(input), altchars);
}

export function base64Decode(input: string, altchars?: string): Result<string> {
  try {
    let base64 = input.trim();
    if (!base64) return emptyOk("");
    // Strip data URI prefix if present (e.g. data:text/plain;base64,...)
    const dataUriMatch = /^data:[^;]+;base64,(.+)$/i.exec(base64);
    if (dataUriMatch) {
      base64 = dataUriMatch[1];
    }
    base64 = base64.replace(/\s+/g, "");

    if (altchars && altchars.length === 2) {
      if (altchars[0] === altchars[1]) {
        return { ok: false, error: "Alternative characters must be two distinct characters." };
      }
      const [c0, c1] = altchars;
      base64 = [...base64].map((ch) => (ch === c0 ? "+" : ch === c1 ? "/" : ch)).join("");
    }

    if (base64.length % 4 === 1) {
      return { ok: false, error: "Invalid Base64 input length." };
    }
    while (base64.length % 4) {
      base64 += "=";
    }

    const bytes = base64ToBytes(base64);
    return { ok: true, value: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, error: "Invalid Base64 input." };
  }
}

function base64UrlToBytes(segment: string): Uint8Array {
  let base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) base64 += "=";
  return base64ToBytes(base64);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface JwtInspection {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  timing: {
    issuedAt?: string;
    notBefore?: string;
    expiresAt?: string;
    status: "valid" | "expired" | "not-yet-valid" | "no-expiry";
  };
}

export function inspectJwt(input: string, now: Date = new Date()): Result<JwtInspection> {
  const parts = input.trim().split(".");
  if (parts.length < 2) return { ok: false, error: "JWT must contain header and payload segments." };
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const header = JSON.parse(decoder.decode(base64UrlToBytes(parts[0]))) as Record<string, unknown>;
    const payload = JSON.parse(decoder.decode(base64UrlToBytes(parts[1]))) as Record<string, unknown>;
    const nowSec = now.getTime() / 1000;

    const formatClaimTime = (val: unknown) =>
      typeof val === "number" && Number.isFinite(val) ? new Date(val * 1000).toISOString() : undefined;

    const issuedAt = formatClaimTime(payload.iat);
    const notBefore = formatClaimTime(payload.nbf);
    const expiresAt = formatClaimTime(payload.exp);

    let status: JwtInspection["timing"]["status"] = "no-expiry";
    if (typeof payload.nbf === "number" && nowSec < payload.nbf) {
      status = "not-yet-valid";
    } else if (typeof payload.exp === "number") {
      status = nowSec >= payload.exp ? "expired" : "valid";
    }

    return {
      ok: true,
      value: {
        header,
        payload,
        signature: parts[2] ? "present" : "missing",
        timing: { issuedAt, notBefore, expiresAt, status },
      },
    };
  } catch {
    return { ok: false, error: "Unable to decode JWT segments." };
  }
}

export function decodeJwt(input: string): Result<string> {
  const inspected = inspectJwt(input);
  if (!inspected.ok) return inspected;
  const { header, payload, signature, timing } = inspected.value;
  return {
    ok: true,
    value: JSON.stringify({ header, payload, signature, timing }, null, 2),
  };
}

const hmacHashMap: Record<string, string> = {
  HS256: "SHA-256",
  HS384: "SHA-384",
  HS512: "SHA-512",
};

export async function signJwtHmac(
  payloadJson: string,
  secret: string,
  alg: "HS256" | "HS384" | "HS512" = "HS256"
): Promise<Result<string>> {
  if (!secret) return { ok: false, error: "Enter a secret key to sign the JWT." };
  let payload: unknown;
  try {
    payload = JSON5.parse(payloadJson);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid payload JSON." };
  }
  try {
    const encoder = new TextEncoder();
    const headerSegment = bytesToBase64Url(encoder.encode(JSON.stringify({ alg, typ: "JWT" })));
    const payloadSegment = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
    const signingInput = `${headerSegment}.${payloadSegment}`;
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: hmacHashMap[alg] },
      false,
      ["sign"]
    );
    const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput));
    const sigSegment = bytesToBase64Url(new Uint8Array(sigBuffer));
    return { ok: true, value: `${signingInput}.${sigSegment}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to sign JWT." };
  }
}

export async function verifyJwtHmac(token: string, secret: string): Promise<Result<boolean>> {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || !parts[2]) return { ok: false, error: "JWT must contain 3 segments with a signature." };
  if (!secret) return { ok: false, error: "Enter a secret key to verify the signature." };
  const inspected = inspectJwt(token);
  if (!inspected.ok) return inspected;
  const alg = String(inspected.value.header.alg ?? "");
  const hashName = hmacHashMap[alg];
  if (!hashName) return { ok: false, error: `Unsupported HMAC algorithm "${alg}". Supports HS256, HS384, HS512.` };

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: hashName },
      false,
      ["verify"]
    );
    const signatureBytes = base64UrlToBytes(parts[2]);
    const dataBytes = encoder.encode(`${parts[0]}.${parts[1]}`);
    const sigCopy = new Uint8Array(signatureBytes.byteLength);
    sigCopy.set(signatureBytes);
    const valid = await crypto.subtle.verify("HMAC", key, sigCopy, dataBytes);
    return { ok: true, value: valid };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Verification failed." };
  }
}

// CRC32 lookup table
const crc32Table = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): string {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = crc32Table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

function md5Hex(bytes: Uint8Array): string {
  const md = forge.md.md5.create();
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  md.update(binary, "raw");
  return md.digest().toHex();
}

export async function digestBytes(bytes: Uint8Array): Promise<Record<string, string>> {
  const buffer = new Uint8Array(bytes.byteLength);
  buffer.set(bytes);
  const shaPairs = await Promise.all(
    ["SHA-1", "SHA-256", "SHA-384", "SHA-512"].map(async (name) => [
      name,
      hex(await crypto.subtle.digest(name, buffer)),
    ])
  );
  return {
    CRC32: crc32(bytes),
    MD5: md5Hex(bytes),
    ...Object.fromEntries(shaPairs),
  };
}

export async function digests(input: string): Promise<Record<string, string>> {
  return digestBytes(new TextEncoder().encode(input));
}

export async function hmacDigests(input: string, secret: string): Promise<Record<string, string>> {
  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(secret);
  const dataBytes = encoder.encode(input);
  const pairs = await Promise.all(
    ["SHA-1", "SHA-256", "SHA-384", "SHA-512"].map(async (name) => {
      const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: name }, false, ["sign"]);
      const sig = await crypto.subtle.sign("HMAC", key, dataBytes);
      return [`HMAC-${name}`, hex(sig)];
    })
  );
  return Object.fromEntries(pairs);
}

export type IdKind = "uuidv4" | "uuidv7" | "ulid" | "nanoid";

function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - (maxUint32 % maxExclusive);
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % maxExclusive;
}

export function generateUuidV7(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const now = BigInt(Date.now());
  bytes[0] = Number((now >> 40n) & 0xffn);
  bytes[1] = Number((now >> 32n) & 0xffn);
  bytes[2] = Number((now >> 24n) & 0xffn);
  bytes[3] = Number((now >> 16n) & 0xffn);
  bytes[4] = Number((now >> 8n) & 0xffn);
  bytes[5] = Number(now & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70; // Version 7
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variant 10
  const hexStr = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hexStr.slice(0, 8)}-${hexStr.slice(8, 12)}-${hexStr.slice(12, 16)}-${hexStr.slice(16, 20)}-${hexStr.slice(20)}`;
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function generateUlid(): string {
  let time = Date.now();
  let timePart = "";
  for (let i = 0; i < 10; i += 1) {
    timePart = CROCKFORD[time % 32] + timePart;
    time = Math.floor(time / 32);
  }
  let randPart = "";
  for (let i = 0; i < 16; i += 1) {
    randPart += CROCKFORD[randomInt(32)];
  }
  return timePart + randPart;
}

const NANOID_ALPHABET = "ModuleSymbhasOwnPr-0123456789ABCDEFGHNRVfgctiUvz_KqYTJkLxpZXIjQW";
export function generateNanoId(size = 21): string {
  let out = "";
  for (let i = 0; i < size; i += 1) {
    out += NANOID_ALPHABET[randomInt(NANOID_ALPHABET.length)];
  }
  return out;
}

export function uuidList(count: number, uppercase = false, kind: IdKind = "uuidv4"): string {
  return Array.from({ length: Math.min(Math.max(count, 1), 100) }, () => {
    const id =
      kind === "uuidv7"
        ? generateUuidV7()
        : kind === "ulid"
          ? generateUlid()
          : kind === "nanoid"
            ? generateNanoId()
            : crypto.randomUUID();
    return uppercase && kind !== "nanoid" ? id.toUpperCase() : id;
  }).join("\n");
}

export function password(
  length: number,
  sets: { lower: boolean; upper: boolean; digits: boolean; symbols: boolean }
): Result<string> {
  const activeSets: string[] = [];
  if (sets.lower) activeSets.push("abcdefghijklmnopqrstuvwxyz");
  if (sets.upper) activeSets.push("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  if (sets.digits) activeSets.push("0123456789");
  if (sets.symbols) activeSets.push("!@#$%^&*()-_=+[]{};:,.?/|");

  const chars = activeSets.join("");
  if (!chars) return { ok: false, error: "Select at least one character set." };

  const safeLength = Math.max(4, Math.min(length, 256));
  const picked: string[] = [];

  // Guarantee at least one character from each enabled set when length permits
  if (safeLength >= activeSets.length) {
    for (const set of activeSets) {
      picked.push(set[randomInt(set.length)]);
    }
  }
  while (picked.length < safeLength) {
    picked.push(chars[randomInt(chars.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = picked.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }

  return { ok: true, value: picked.join("") };
}

export function randomStrings(length: number, count: number, alphabet: string): Result<string> {
  const chars = [...alphabet];
  if (!chars.length) return { ok: false, error: "Enter at least one character in the alphabet." };
  const safeLength = Math.max(1, Math.min(length, 512));
  const safeCount = Math.max(1, Math.min(count, 200));
  const rows = Array.from({ length: safeCount }, () => {
    let out = "";
    for (let i = 0; i < safeLength; i += 1) {
      out += chars[randomInt(chars.length)];
    }
    return out;
  });
  return { ok: true, value: rows.join("\n") };
}

function writeStringBytes(str: string): Uint8Array {
  const bytes = new TextEncoder().encode(str);
  const res = new Uint8Array(4 + bytes.length);
  const view = new DataView(res.buffer);
  view.setUint32(0, bytes.length);
  res.set(bytes, 4);
  return res;
}

function writeVectorBytes(bytes: Uint8Array): Uint8Array {
  const res = new Uint8Array(4 + bytes.length);
  const view = new DataView(res.buffer);
  view.setUint32(0, bytes.length);
  res.set(bytes, 4);
  return res;
}

function writeUint32Bytes(val: number): Uint8Array {
  const res = new Uint8Array(4);
  const view = new DataView(res.buffer);
  view.setUint32(0, val);
  return res;
}

export interface SshKeyPairResult {
  publicKey: string;
  privateKey: string;
}

function generateRsaKeyPairAsync(bits: number): Promise<forge.pki.rsa.KeyPair> {
  return new Promise((resolve, reject) => {
    forge.pki.rsa.generateKeyPair({ bits, e: 0x10001, workers: -1 }, (err, keypair) => {
      if (err) reject(err);
      else resolve(keypair);
    });
  });
}

export async function generateSshKeyPair(options: {
  algorithm: "ed25519" | "rsa";
  bits?: number;
  comment?: string;
  passphrase?: string;
}): Promise<Result<SshKeyPairResult>> {
  const comment = options.comment || "";
  const passphrase = options.passphrase || "";

  if (options.algorithm === "rsa") {
    try {
      const bits = options.bits || 3072;
      const keypair =
        typeof Worker !== "undefined"
          ? await generateRsaKeyPairAsync(bits)
          : forge.pki.rsa.generateKeyPair({ bits, e: 0x10001 });
      const pubSsh = forge.ssh.publicKeyToOpenSSH(keypair.publicKey, comment);
      const privSsh = forge.ssh.privateKeyToOpenSSH(keypair.privateKey, passphrase);
      return {
        ok: true,
        value: {
          publicKey: pubSsh,
          privateKey: privSsh,
        },
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Failed to generate RSA key pair." };
    }
  } else if (options.algorithm === "ed25519") {
    try {
      const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
      const pubBuffer = await crypto.subtle.exportKey("raw", pair.publicKey);
      const pubKeyBytes = new Uint8Array(pubBuffer);

      const privBuffer = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
      const privBytes = new Uint8Array(privBuffer);
      const privKeyBytes = privBytes.slice(-32);

      const pubKeyWire = new Uint8Array(4 + 11 + 4 + 32);
      const pubView = new DataView(pubKeyWire.buffer);
      pubView.setUint32(0, 11);
      pubKeyWire.set(new TextEncoder().encode("ssh-ed25519"), 4);
      pubView.setUint32(15, 32);
      pubKeyWire.set(pubKeyBytes, 19);

      const base64Pub = bytesToBase64(pubKeyWire);
      const publicKey = `ssh-ed25519 ${base64Pub}${comment ? " " + comment : ""}`;

      const magic = new Uint8Array([...new TextEncoder().encode("openssh-key-v1"), 0]);

      const checkArr = new Uint32Array(1);
      crypto.getRandomValues(checkArr);
      const checkint = checkArr[0];
      const privHeader = new Uint8Array(8);
      const privHeaderView = new DataView(privHeader.buffer);
      privHeaderView.setUint32(0, checkint);
      privHeaderView.setUint32(4, checkint);

      const keyTypeBytes = writeStringBytes("ssh-ed25519");
      const pubKeyVector = writeVectorBytes(pubKeyBytes);

      const privAndPub = new Uint8Array(64);
      privAndPub.set(privKeyBytes, 0);
      privAndPub.set(pubKeyBytes, 32);
      const privAndPubVector = writeVectorBytes(privAndPub);

      const commentBytes = writeStringBytes(comment);

      const totalPrivDataLen =
        privHeader.length + keyTypeBytes.length + pubKeyVector.length + privAndPubVector.length + commentBytes.length;
      const privData = new Uint8Array(totalPrivDataLen);
      let offset = 0;
      privData.set(privHeader, offset); offset += privHeader.length;
      privData.set(keyTypeBytes, offset); offset += keyTypeBytes.length;
      privData.set(pubKeyVector, offset); offset += pubKeyVector.length;
      privData.set(privAndPubVector, offset); offset += privAndPubVector.length;
      privData.set(commentBytes, offset);

      const padLen = 8 - (privData.length % 8);
      const paddedPrivData = new Uint8Array(privData.length + padLen);
      paddedPrivData.set(privData, 0);
      for (let i = 0; i < padLen; i++) {
        paddedPrivData[privData.length + i] = i + 1;
      }

      const ciphername = writeStringBytes("none");
      const kdfname = writeStringBytes("none");
      const kdfoptions = writeStringBytes("");
      const numKeys = writeUint32Bytes(1);
      const pubKeysVector = writeVectorBytes(pubKeyWire);
      const privKeysVector = writeVectorBytes(paddedPrivData);

      const totalLen =
        magic.length +
        ciphername.length +
        kdfname.length +
        kdfoptions.length +
        numKeys.length +
        pubKeysVector.length +
        privKeysVector.length;
      const finalBytes = new Uint8Array(totalLen);
      let finalOffset = 0;
      finalBytes.set(magic, finalOffset); finalOffset += magic.length;
      finalBytes.set(ciphername, finalOffset); finalOffset += ciphername.length;
      finalBytes.set(kdfname, finalOffset); finalOffset += kdfname.length;
      finalBytes.set(kdfoptions, finalOffset); finalOffset += kdfoptions.length;
      finalBytes.set(numKeys, finalOffset); finalOffset += numKeys.length;
      finalBytes.set(pubKeysVector, finalOffset); finalOffset += pubKeysVector.length;
      finalBytes.set(privKeysVector, finalOffset);

      const base64Priv = bytesToBase64(finalBytes);
      const formattedPriv =
        "-----BEGIN OPENSSH PRIVATE KEY-----\n" +
        (base64Priv.match(/.{1,70}/g) || [base64Priv]).join("\n") +
        "\n-----END OPENSSH PRIVATE KEY-----";

      return {
        ok: true,
        value: {
          publicKey,
          privateKey: formattedPriv,
        },
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Failed to generate Ed25519 key pair." };
    }
  }

  return { ok: false, error: "Unsupported algorithm." };
}

const lorem =
  "Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua";
export function loremIpsum(paragraphs: number): string {
  return Array.from(
    { length: Math.min(Math.max(paragraphs, 1), 20) },
    (_, i) =>
      `${lorem}${
        i % 2
          ? " Ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat."
          : "."
      }`
  ).join("\n\n");
}

export function inspectString(input: string): string {
  const encoder = new TextEncoder();
  const lines = input.length ? input.split(/\r\n|\r|\n/).length : 0;
  const codePoints = [...input];
  const visible = input
    .replace(/ /g, "·")
    .replace(/\t/g, "→\t")
    .replace(/\r/g, "␍")
    .replace(/\n/g, "␊\n");
  const codePointRows = codePoints.slice(0, 200).map((char, index) => {
    const value = char.codePointAt(0) ?? 0;
    return `${String(index + 1).padStart(3, " ")}  U+${value.toString(16).toUpperCase().padStart(4, "0")}  ${JSON.stringify(char)}`;
  });

  return [
    `Characters: ${input.length}`,
    `Code points: ${codePoints.length}`,
    `UTF-8 bytes: ${encoder.encode(input).length}`,
    `Lines: ${lines}`,
    `Words: ${input.trim() ? input.trim().split(/\s+/).length : 0}`,
    "",
    "Visible whitespace:",
    visible,
    "",
    "Code points:",
    codePointRows.join("\n") || "(none)",
    codePoints.length > 200 ? `\n... ${codePoints.length - 200} more` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (char) => entityMap[char]);
}

export function markdownToHtml(input: string): string {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const html: string[] = [];
  let listType: "ul" | "ol" | null = null;
  let inCodeBlock = false;
  let codeLines: string[] = [];
  let codeLang = "";
  let quoteLines: string[] = [];
  let paragraph: string[] = [];

  const inline = (text: string) =>
    escapeHtml(text)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/~~([^~]+)~~/g, "<del>$1</del>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${inline(paragraph.join(" "))}</p>`);
      paragraph = [];
    }
  };
  const closeList = () => {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  };
  const flushQuote = () => {
    if (quoteLines.length) {
      html.push(`<blockquote><p>${inline(quoteLines.join(" "))}</p></blockquote>`);
      quoteLines = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (/^```/.test(line)) {
      if (inCodeBlock) {
        const cls = codeLang ? ` class="language-${escapeHtml(codeLang)}"` : "";
        html.push(`<pre><code${cls}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCodeBlock = false;
        codeLines = [];
        codeLang = "";
      } else {
        flushParagraph();
        closeList();
        flushQuote();
        inCodeBlock = true;
        codeLang = line.slice(3).trim();
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    // GFM table detection
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(lines[i + 1])
    ) {
      flushParagraph();
      closeList();
      flushQuote();
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((cell) => cell.trim());
      const headers = splitRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        bodyRows.push(splitRow(lines[i]));
        i += 1;
      }
      i -= 1;
      html.push(
        `<table><thead><tr>${headers.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${bodyRows
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`
      );
      continue;
    }

    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    const ulItem = /^[-*+]\s+(.+)$/.exec(line);
    const olItem = /^\d+\.\s+(.+)$/.exec(line);
    const quote = /^>\s*(.*)$/.exec(line);
    const hr = /^([-*_]){3,}\s*$/.test(line.trim());

    if (!line.trim()) {
      flushParagraph();
      closeList();
      flushQuote();
    } else if (hr) {
      flushParagraph();
      closeList();
      flushQuote();
      html.push("<hr />");
    } else if (heading) {
      flushParagraph();
      closeList();
      flushQuote();
      html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    } else if (quote) {
      flushParagraph();
      closeList();
      quoteLines.push(quote[1]);
    } else if (ulItem) {
      flushParagraph();
      flushQuote();
      if (listType !== "ul") {
        closeList();
        html.push("<ul>");
        listType = "ul";
      }
      html.push(`<li>${inline(ulItem[1])}</li>`);
    } else if (olItem) {
      flushParagraph();
      flushQuote();
      if (listType !== "ol") {
        closeList();
        html.push("<ol>");
        listType = "ol";
      }
      html.push(`<li>${inline(olItem[1])}</li>`);
    } else {
      closeList();
      flushQuote();
      paragraph.push(line.trim());
    }
  }

  if (inCodeBlock) {
    html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }
  flushParagraph();
  closeList();
  flushQuote();
  return html.join("\n");
}

export type WebFormatLanguage = "html" | "css" | "javascript";
export type WebFormatMode = "beautify" | "minify";

const HTML_VOID_TAGS = /^(<area|<base|<br|<col|<embed|<hr|<img|<input|<link|<meta|<param|<source|<track|<wbr)\b/i;

function indentMarkup(input: string): string {
  let depth = 0;
  return input
    .replace(/>\s*</g, ">\n<")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (/^<\//.test(line)) depth = Math.max(0, depth - 1);
      const output = `${"  ".repeat(depth)}${line}`;
      if (/^<[^!?/][^>]*[^/]?>$/.test(line) && !/<\/[^>]+>$/.test(line) && !HTML_VOID_TAGS.test(line)) {
        depth += 1;
      }
      return output;
    })
    .join("\n");
}

function stripCommentsPreserveStrings(input: string, allowLineComments: boolean): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < input.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      while (i < input.length && !(input[i] === "*" && input[i + 1] === "/")) i += 1;
      i += 2;
      out += " ";
      continue;
    }

    if (allowLineComments && ch === "/" && next === "/") {
      i += 2;
      while (i < input.length && input[i] !== "\n" && input[i] !== "\r") i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function minifyCodePreserveStrings(input: string, allowLineComments: boolean): string {
  const stripped = stripCommentsPreserveStrings(input, allowLineComments);
  let out = "";
  let quote: string | null = null;
  let pendingSpace = false;

  for (let i = 0; i < stripped.length; i += 1) {
    const ch = stripped[i];
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < stripped.length) {
        out += stripped[i + 1];
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === "`") {
      if (pendingSpace && out && !/[{}:;,>([]/.test(out[out.length - 1])) out += " ";
      pendingSpace = false;
      quote = ch;
      out += ch;
      continue;
    }

    if (/\s/.test(ch)) {
      pendingSpace = true;
      continue;
    }

    if (/[{}:;,>]/.test(ch)) {
      pendingSpace = false;
      out += ch;
      continue;
    }

    if (pendingSpace && out && !/[{}:;,>(\[]/.test(out[out.length - 1])) {
      out += " ";
    }
    pendingSpace = false;
    out += ch;
  }

  return out.trim();
}

function indentCode(input: string): string {
  let out = "";
  let depth = 0;
  let parenDepth = 0;
  let quote: string | null = null;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < input.length) {
        out += input[i + 1];
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      out += ch;
      continue;
    }

    if (ch === "(") parenDepth += 1;
    if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);

    if (ch === "{") {
      out += " {\n";
    } else if (ch === "}") {
      out += "\n}\n";
    } else if (ch === ";" && parenDepth === 0) {
      out += ";\n";
    } else {
      out += ch;
    }
  }

  return out
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.startsWith("}")) depth = Math.max(0, depth - 1);
      const formatted = `${"  ".repeat(depth)}${line}`;
      if (line.endsWith("{")) depth += 1;
      return formatted;
    })
    .join("\n");
}

export function formatWebCode(input: string, language: WebFormatLanguage, mode: WebFormatMode): Result<string> {
  if (!input.trim()) return emptyOk("");
  if (mode === "minify") {
    if (language === "html") {
      const withoutComments = input.replace(/<!--[\s\S]*?-->/g, "");
      return {
        ok: true,
        value: withoutComments.replace(/\s+/g, " ").replace(/>\s+</g, "><").trim(),
      };
    }
    return {
      ok: true,
      value: minifyCodePreserveStrings(input, language === "javascript"),
    };
  }
  return { ok: true, value: language === "html" ? indentMarkup(input) : indentCode(input) };
}

export function colorInfo(input: string): Result<{ css: string; output: string }> {
  const trimmed = input.trim();
  let rgb: [number, number, number] | null = null;
  const hexMatch = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(trimmed);
  const rgbMatch = /^rgba?\((\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})/i.exec(trimmed);
  const hslMatch = /^hsla?\(([-\d.]+)(?:deg)?[,\s]+([-\d.]+)%[,\s]+([-\d.]+)%/i.exec(trimmed);

  if (hexMatch) {
    const full = hexMatch[1].length === 3 ? [...hexMatch[1]].map((char) => char + char).join("") : hexMatch[1];
    rgb = [0, 2, 4].map((offset) => Number.parseInt(full.slice(offset, offset + 2), 16)) as [number, number, number];
  } else if (rgbMatch) {
    rgb = [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  } else if (hslMatch) {
    rgb = hslToRgb(Number(hslMatch[1]), Number(hslMatch[2]), Number(hslMatch[3]));
  }

  if (!rgb || rgb.some((value) => value < 0 || value > 255)) return { ok: false, error: "Enter a HEX, RGB, or HSL color." };
  const [r, g, b] = rgb;
  const hexValue = `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  const [h, s, l] = rgbToHsl(r, g, b);
  return {
    ok: true,
    value: {
      css: hexValue,
      output: [
        `HEX: ${hexValue}`,
        `RGB: rgb(${r}, ${g}, ${b})`,
        `HSL: hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`,
      ].join("\n"),
    },
  };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = (((h % 360) + 360) % 360) / 360;
  s /= 100;
  l /= 100;
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return [l, l, l].map((value) => Math.round(value * 255)) as [number, number, number];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)].map((value) => Math.round(value * 255)) as [number, number, number];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return [h < 0 ? h + 360 : h, s * 100, l * 100];
}

export interface ParsedUrlData {
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  pathname: string;
  hash: string;
  params: Array<{ key: string; value: string }>;
}

export function parseUrlParts(input: string): Result<ParsedUrlData> {
  try {
    const url = new URL(input);
    const params: Array<{ key: string; value: string }> = [];
    url.searchParams.forEach((value, key) => params.push({ key, value }));
    return {
      ok: true,
      value: {
        protocol: url.protocol,
        username: url.username,
        password: url.password,
        hostname: url.hostname,
        port: url.port,
        pathname: url.pathname,
        hash: url.hash.replace(/^#/, ""),
        params,
      },
    };
  } catch {
    return { ok: false, error: "Invalid URL." };
  }
}

export function buildUrlFromParts(parts: ParsedUrlData): Result<string> {
  try {
    const protocol = parts.protocol.endsWith(":") ? parts.protocol : `${parts.protocol || "https"}:`;
    const host = parts.hostname.trim();
    if (!host) return { ok: false, error: "Hostname is required." };
    const url = new URL(`${protocol}//${host}`);
    if (parts.username) url.username = parts.username;
    if (parts.password) url.password = parts.password;
    if (parts.port.trim()) url.port = parts.port.trim();
    url.pathname = parts.pathname || "/";
    for (const param of parts.params) {
      if (param.key !== "" || param.value !== "") {
        url.searchParams.append(param.key, param.value);
      }
    }
    url.hash = parts.hash ? `#${parts.hash.replace(/^#/, "")}` : "";
    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, error: "Unable to build URL from these parts." };
  }
}

export function parseUrl(input: string): Result<string> {
  try {
    const url = new URL(input);
    return {
      ok: true,
      value: JSON.stringify(
        {
          protocol: url.protocol,
          username: url.username,
          password: url.password ? "present" : "",
          host: url.host,
          hostname: url.hostname,
          port: url.port,
          pathname: url.pathname,
          search: url.search,
          hash: url.hash,
          query: Object.fromEntries(url.searchParams.entries()),
        },
        null,
        2
      ),
    };
  } catch {
    return { ok: false, error: "Invalid URL." };
  }
}

export interface DiffChunk {
  type: "match" | "delete" | "insert";
  value: string;
}

export interface DiffOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
}

function normalizeToken(token: string, options?: DiffOptions): string {
  let out = token;
  if (options?.ignoreWhitespace) out = out.replace(/\s+/g, " ").trim();
  if (options?.ignoreCase) out = out.toLowerCase();
  return out;
}

function myersSequenceDiff(
  left: string[],
  right: string[],
  maxDistance: number,
  compare: (a: string, b: string) => boolean
): DiffChunk[] | null {
  const trace: Array<Map<number, number>> = [];
  const max = Math.min(left.length + right.length, maxDistance);
  const frontier = new Map<number, number>([[1, 0]]);

  for (let distance = 0; distance <= max; distance += 1) {
    trace.push(new Map(frontier));
    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      const down = frontier.get(diagonal + 1) ?? -1;
      const rightVal = frontier.get(diagonal - 1) ?? -1;
      let x = diagonal === -distance || (diagonal !== distance && rightVal < down) ? down : rightVal + 1;
      let y = x - diagonal;

      while (x < left.length && y < right.length && compare(left[x], right[y])) {
        x += 1;
        y += 1;
      }
      frontier.set(diagonal, x);

      if (x >= left.length && y >= right.length) {
        return mergeDiffChunks(reconstructDiff(left, right, trace));
      }
    }
  }

  return null;
}

function reconstructDiff(left: string[], right: string[], trace: Array<Map<number, number>>): DiffChunk[] {
  const chunks: DiffChunk[] = [];
  let x = left.length;
  let y = right.length;

  for (let distance = trace.length - 1; distance > 0; distance -= 1) {
    const frontier = trace[distance];
    const diagonal = x - y;
    const down = frontier.get(diagonal + 1) ?? -1;
    const rightStep = frontier.get(diagonal - 1) ?? -1;
    const previousDiagonal =
      diagonal === -distance || (diagonal !== distance && rightStep < down) ? diagonal + 1 : diagonal - 1;
    const previousX = frontier.get(previousDiagonal) ?? 0;
    const previousY = previousX - previousDiagonal;

    while (x > previousX && y > previousY) {
      chunks.push({ type: "match", value: left[x - 1] });
      x -= 1;
      y -= 1;
    }

    if (x === previousX) {
      chunks.push({ type: "insert", value: right[y - 1] });
      y -= 1;
    } else {
      chunks.push({ type: "delete", value: left[x - 1] });
      x -= 1;
    }
  }

  while (x > 0 && y > 0) {
    chunks.push({ type: "match", value: left[x - 1] });
    x -= 1;
    y -= 1;
  }
  while (x > 0) {
    chunks.push({ type: "delete", value: left[x - 1] });
    x -= 1;
  }
  while (y > 0) {
    chunks.push({ type: "insert", value: right[y - 1] });
    y -= 1;
  }

  return chunks.reverse();
}

function mergeDiffChunks(chunks: DiffChunk[]): DiffChunk[] {
  return chunks.reduce<DiffChunk[]>((merged, chunk) => {
    const previous = merged[merged.length - 1];
    if (previous?.type === chunk.type) previous.value += chunk.value;
    else merged.push({ ...chunk });
    return merged;
  }, []);
}

export function diffTextChunks(left: string, right: string, options?: DiffOptions): DiffChunk[] {
  const compare = (a: string, b: string) =>
    options?.ignoreCase ? a.toLowerCase() === b.toLowerCase() : a === b;

  if (options?.ignoreWhitespace) {
    const leftNorm = left.replace(/\r\n/g, "\n");
    const rightNorm = right.replace(/\r\n/g, "\n");
    if (normalizeToken(leftNorm, options) === normalizeToken(rightNorm, options)) {
      return left ? [{ type: "match", value: left }] : [];
    }
  } else if (compare(left, right)) {
    return left ? [{ type: "match", value: left }] : [];
  }

  // Bound character-level Myers to avoid O(D^2) memory blowup on large inputs
  const MAX_CHAR_TOTAL = 2000;
  const MAX_CHAR_DISTANCE = 600;

  if (left.length + right.length <= MAX_CHAR_TOTAL) {
    const leftChars = Array.from(left);
    const rightChars = Array.from(right);
    const charResult = myersSequenceDiff(leftChars, rightChars, MAX_CHAR_DISTANCE, compare);
    if (charResult) return charResult;
  }

  // Fallback for large texts: line-level Myers diff with bounded memory
  const leftLines = left.split(/(?<=\n)/);
  const rightLines = right.split(/(?<=\n)/);
  const lineResult = myersSequenceDiff(leftLines, rightLines, 1200, (a, b) =>
    normalizeToken(a, options) === normalizeToken(b, options)
  );
  if (lineResult) return lineResult;

  // Extreme fallback when inputs are both gigantic and completely different
  const chunks: DiffChunk[] = [];
  if (left) chunks.push({ type: "delete", value: left });
  if (right) chunks.push({ type: "insert", value: right });
  return chunks;
}

export interface LineDiffRow {
  type: "match" | "delete" | "insert" | "modify";
  leftLine?: number;
  rightLine?: number;
  leftText: string;
  rightText: string;
  leftChunks?: DiffChunk[];
  rightChunks?: DiffChunk[];
}

export function diffLineRows(left: string, right: string, options?: DiffOptions): LineDiffRow[] {
  const leftLines = left.replace(/\r\n/g, "\n").split("\n");
  const rightLines = right.replace(/\r\n/g, "\n").split("\n");
  const compare = (a: string, b: string) => normalizeToken(a, options) === normalizeToken(b, options);

  const trace: Array<Map<number, number>> = [];
  const max = Math.min(leftLines.length + rightLines.length, 2000);
  const frontier = new Map<number, number>([[1, 0]]);
  let rawOps: Array<{ type: "match" | "delete" | "insert"; text: string }> | null = null;

  for (let distance = 0; distance <= max; distance += 1) {
    trace.push(new Map(frontier));
    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      const down = frontier.get(diagonal + 1) ?? -1;
      const rightVal = frontier.get(diagonal - 1) ?? -1;
      let x = diagonal === -distance || (diagonal !== distance && rightVal < down) ? down : rightVal + 1;
      let y = x - diagonal;

      while (x < leftLines.length && y < rightLines.length && compare(leftLines[x], rightLines[y])) {
        x += 1;
        y += 1;
      }
      frontier.set(diagonal, x);

      if (x >= leftLines.length && y >= rightLines.length) {
        const ops: Array<{ type: "match" | "delete" | "insert"; text: string }> = [];
        let cx = leftLines.length;
        let cy = rightLines.length;
        for (let d = trace.length - 1; d > 0; d -= 1) {
          const f = trace[d];
          const diag = cx - cy;
          const dn = f.get(diag + 1) ?? -1;
          const rt = f.get(diag - 1) ?? -1;
          const prevDiag = diag === -d || (diag !== d && rt < dn) ? diag + 1 : diag - 1;
          const px = f.get(prevDiag) ?? 0;
          const py = px - prevDiag;
          while (cx > px && cy > py) {
            ops.push({ type: "match", text: leftLines[cx - 1] });
            cx -= 1;
            cy -= 1;
          }
          if (cx === px) {
            ops.push({ type: "insert", text: rightLines[cy - 1] });
            cy -= 1;
          } else {
            ops.push({ type: "delete", text: leftLines[cx - 1] });
            cx -= 1;
          }
        }
        while (cx > 0 && cy > 0) {
          ops.push({ type: "match", text: leftLines[cx - 1] });
          cx -= 1;
          cy -= 1;
        }
        while (cx > 0) {
          ops.push({ type: "delete", text: leftLines[cx - 1] });
          cx -= 1;
        }
        while (cy > 0) {
          ops.push({ type: "insert", text: rightLines[cy - 1] });
          cy -= 1;
        }
        rawOps = ops.reverse();
        break;
      }
    }
    if (rawOps) break;
  }

  if (!rawOps) {
    rawOps = [
      ...leftLines.map((text) => ({ type: "delete" as const, text })),
      ...rightLines.map((text) => ({ type: "insert" as const, text })),
    ];
  }

  const rows: LineDiffRow[] = [];
  let leftNum = 1;
  let rightNum = 1;
  let i = 0;

  while (i < rawOps.length) {
    const op = rawOps[i];
    if (op.type === "match") {
      rows.push({
        type: "match",
        leftLine: leftNum++,
        rightLine: rightNum++,
        leftText: leftLines[leftNum - 2],
        rightText: rightLines[rightNum - 2],
      });
      i += 1;
      continue;
    }

    const deletes: string[] = [];
    const inserts: string[] = [];
    while (i < rawOps.length && rawOps[i].type === "delete") {
      deletes.push(rawOps[i].text);
      i += 1;
    }
    while (i < rawOps.length && rawOps[i].type === "insert") {
      inserts.push(rawOps[i].text);
      i += 1;
    }

    const pairCount = Math.max(deletes.length, inserts.length);
    for (let k = 0; k < pairCount; k += 1) {
      const hasLeft = k < deletes.length;
      const hasRight = k < inserts.length;
      if (hasLeft && hasRight) {
        const inlineChunks = diffTextChunks(deletes[k], inserts[k], options);
        rows.push({
          type: "modify",
          leftLine: leftNum++,
          rightLine: rightNum++,
          leftText: deletes[k],
          rightText: inserts[k],
          leftChunks: inlineChunks.filter((c) => c.type !== "insert"),
          rightChunks: inlineChunks.filter((c) => c.type !== "delete"),
        });
      } else if (hasLeft) {
        rows.push({
          type: "delete",
          leftLine: leftNum++,
          leftText: deletes[k],
          rightText: "",
        });
      } else {
        rows.push({
          type: "insert",
          rightLine: rightNum++,
          leftText: "",
          rightText: inserts[k],
        });
      }
    }
  }

  return rows;
}

export function diffUnified(left: string, right: string, options?: DiffOptions): string {
  const rows = diffLineRows(left, right, options);
  const body: string[] = [];
  let leftCount = 0;
  let rightCount = 0;

  for (const row of rows) {
    if (row.type === "match") {
      body.push(` ${row.leftText}`);
      leftCount += 1;
      rightCount += 1;
    } else if (row.type === "delete") {
      body.push(`-${row.leftText}`);
      leftCount += 1;
    } else if (row.type === "insert") {
      body.push(`+${row.rightText}`);
      rightCount += 1;
    } else {
      body.push(`-${row.leftText}`);
      body.push(`+${row.rightText}`);
      leftCount += 1;
      rightCount += 1;
    }
  }

  return [`--- a/original.txt`, `+++ b/changed.txt`, `@@ -1,${leftCount} +1,${rightCount} @@`, ...body].join("\n");
}

export function diffText(left: string, right: string, options?: DiffOptions): string {
  return diffUnified(left, right, options);
}

export function parseCertificateHost(value: string, fallbackPort = 443): { host: string; port: number } {
  const input = value.trim() || "example.com";
  try {
    const url = input.includes("://") ? new URL(input) : new URL(`https://${input}`);
    const host = (url.hostname || "example.com").replace(/^\[|\]$/g, "");
    const rawPort = Number(url.port || fallbackPort || 443);
    const port = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 443;
    return { host, port };
  } catch {
    const port = Number.isInteger(fallbackPort) && fallbackPort > 0 && fallbackPort <= 65535 ? fallbackPort : 443;
    return { host: input, port };
  }
}

export function certificateInfo(input: string): Result<string> {
  if (!input.trim()) return emptyOk("");
  try {
    const blocks = input.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [input];
    const certificates = blocks.map((block, index) => ({ position: index + 1, ...parseCertificateSummary(block) }));

    return {
      ok: true,
      value: JSON.stringify(certificates.length === 1 ? certificates[0] : certificates, null, 2),
    };
  } catch {
    return { ok: false, error: "Paste a valid PEM encoded X.509 certificate." };
  }
}

function parseCertificateSummary(pem: string) {
  try {
    const cert = forge.pki.certificateFromPem(pem);
    const subjectAltName = cert.extensions.find((extension) => extension.name === "subjectAltName") as
      | { altNames?: Array<{ type: number; value?: string }> }
      | undefined;
    const dnsNames =
      subjectAltName?.altNames
        ?.filter((name) => name.type === 2 && name.value)
        .map((name) => name.value) ?? [];

    return {
      subject: cert.subject.attributes.map((a) => `${a.shortName || a.name}=${a.value}`).join(", "),
      issuer: cert.issuer.attributes.map((a) => `${a.shortName || a.name}=${a.value}`).join(", "),
      serialNumber: cert.serialNumber,
      validFrom: cert.validity.notBefore.toISOString(),
      validTo: cert.validity.notAfter.toISOString(),
      dnsNames,
    };
  } catch {
    return parseCertificateAsn1(pem);
  }
}

function parseCertificateAsn1(pem: string) {
  const message = forge.pem.decode(pem)[0];
  if (!message?.body) throw new Error("Invalid PEM certificate.");

  const cert = forge.asn1.fromDer(message.body);
  const tbs = child(cert, 0);
  let cursor = child(tbs, 0).tagClass === forge.asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  const serialNumber = bytesToHex(String(child(tbs, cursor++).value));
  cursor += 1; // signature algorithm
  const issuer = readName(child(tbs, cursor++));
  const validity = child(tbs, cursor++);
  const validFrom = readTime(child(validity, 0)).toISOString();
  const validTo = readTime(child(validity, 1)).toISOString();
  const subject = readName(child(tbs, cursor++));
  const dnsNames = readDnsNames(tbs);

  return { subject, issuer, serialNumber, validFrom, validTo, dnsNames };
}

function child(node: forge.asn1.Asn1, index: number): forge.asn1.Asn1 {
  if (!Array.isArray(node.value) || !node.value[index]) throw new Error("Invalid X.509 structure.");
  return node.value[index] as forge.asn1.Asn1;
}

function readName(name: forge.asn1.Asn1): string {
  if (!Array.isArray(name.value)) return "";
  return name.value
    .flatMap((rdn) => {
      if (!Array.isArray(rdn.value)) return [];
      return rdn.value.map((attribute) => {
        const oid = forge.asn1.derToOid(String(child(attribute as forge.asn1.Asn1, 0).value));
        const value = String(child(attribute as forge.asn1.Asn1, 1).value);
        return `${oidName(oid)}=${value}`;
      });
    })
    .join(", ");
}

function readTime(node: forge.asn1.Asn1): Date {
  const value = String(node.value);
  if (node.type === forge.asn1.Type.UTCTIME) return forge.asn1.utcTimeToDate(value);
  if (node.type === forge.asn1.Type.GENERALIZEDTIME) return forge.asn1.generalizedTimeToDate(value);
  throw new Error("Invalid certificate validity time.");
}

function readDnsNames(tbs: forge.asn1.Asn1): string[] {
  if (!Array.isArray(tbs.value)) return [];
  const extensionsWrapper = tbs.value.find(
    (node) => (node as forge.asn1.Asn1).tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && (node as forge.asn1.Asn1).type === 3
  ) as forge.asn1.Asn1 | undefined;
  const extensions = extensionsWrapper ? child(extensionsWrapper, 0) : undefined;
  if (!extensions || !Array.isArray(extensions.value)) return [];

  const subjectAltName = extensions.value.find((extension) => {
    const oid = forge.asn1.derToOid(String(child(extension as forge.asn1.Asn1, 0).value));
    return oid === "2.5.29.17";
  }) as forge.asn1.Asn1 | undefined;
  if (!subjectAltName) return [];

  const extensionValue = child(
    subjectAltName,
    Array.isArray(subjectAltName.value) && subjectAltName.value.length === 3 ? 2 : 1
  );
  const generalNames = forge.asn1.fromDer(String(extensionValue.value));
  if (!Array.isArray(generalNames.value)) return [];
  return generalNames.value
    .filter(
      (name) => (name as forge.asn1.Asn1).tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && (name as forge.asn1.Asn1).type === 2
    )
    .map((name) => String((name as forge.asn1.Asn1).value));
}

function bytesToHex(bytes: string): string {
  return [...bytes]
    .map((char) => char.charCodeAt(0).toString(16).padStart(2, "0"))
    .join("")
    .replace(/^00/, "");
}

function oidName(oid: string): string {
  const names: Record<string, string> = {
    "2.5.4.3": "CN",
    "2.5.4.6": "C",
    "2.5.4.7": "L",
    "2.5.4.8": "ST",
    "2.5.4.10": "O",
    "2.5.4.11": "OU",
    "1.2.840.113549.1.9.1": "E",
  };
  return names[oid] ?? oid;
}

export async function retrieveServerCertificate(target: string, port: number): Promise<Result<string>> {
  if (!target.trim()) return { ok: false, error: "Enter a hostname or HTTPS URL." };

  const isLocal =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const baseUrl = isLocal ? "" : "https://sword-api.chunyangwen.com";

  const response = await fetch(
    `${baseUrl}/api/certificate?target=${encodeURIComponent(target.trim())}&port=${encodeURIComponent(String(port))}`
  );
  const payload = (await response.json().catch(() => ({}))) as { certificates?: string[]; error?: string };

  if (!response.ok) {
    if (response.status === 404) {
      return {
        ok: false,
        error:
          "Certificate retrieval needs a server-side /api/certificate endpoint. Static deployments like GitHub Pages cannot open TLS sockets, so use the OpenSSL command shown above or run the app locally.",
      };
    }
    return { ok: false, error: payload.error || `Certificate retrieval failed with HTTP ${response.status}.` };
  }

  if (!payload.certificates?.length) {
    return { ok: false, error: "The server did not return a certificate chain." };
  }

  return { ok: true, value: payload.certificates.join("\n\n") };
}

export const httpStatuses = [
  [100, "Continue"],
  [101, "Switching Protocols"],
  [102, "Processing"],
  [103, "Early Hints"],
  [200, "OK"],
  [201, "Created"],
  [202, "Accepted"],
  [204, "No Content"],
  [206, "Partial Content"],
  [301, "Moved Permanently"],
  [302, "Found"],
  [303, "See Other"],
  [304, "Not Modified"],
  [307, "Temporary Redirect"],
  [308, "Permanent Redirect"],
  [400, "Bad Request"],
  [401, "Unauthorized"],
  [402, "Payment Required"],
  [403, "Forbidden"],
  [404, "Not Found"],
  [405, "Method Not Allowed"],
  [408, "Request Timeout"],
  [409, "Conflict"],
  [410, "Gone"],
  [413, "Content Too Large"],
  [415, "Unsupported Media Type"],
  [418, "I'm a teapot"],
  [422, "Unprocessable Content"],
  [429, "Too Many Requests"],
  [500, "Internal Server Error"],
  [501, "Not Implemented"],
  [502, "Bad Gateway"],
  [503, "Service Unavailable"],
  [504, "Gateway Timeout"],
] as const;

export async function dnsLookup(name: string, type: string): Promise<Result<string>> {
  if (!name.trim()) return emptyOk("");
  const response = await fetch(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name.trim())}&type=${encodeURIComponent(type)}`,
    { headers: { accept: "application/dns-json" } }
  );
  if (!response.ok) return { ok: false, error: `DNS-over-HTTPS failed with HTTP ${response.status}.` };
  return { ok: true, value: JSON.stringify(await response.json(), null, 2) };
}

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function fetchLocalCheatsheet(platform: string, command: string): Promise<Result<{ content: string }>> {
  if (!command.trim()) return emptyOk({ content: "" });
  try {
    let response = await fetch(`./cheatsheets/${platform}/${encodeURIComponent(command.trim())}.md`);
    let content = await response.text();
    let isHtml =
      content.trim().toLowerCase().startsWith("<!doctype html>") || content.trim().toLowerCase().startsWith("<html");

    if (!response.ok || isHtml) {
      response = await fetch(`./cheatsheets/common/${encodeURIComponent(command.trim())}.md`);
      content = await response.text();
      isHtml =
        content.trim().toLowerCase().startsWith("<!doctype html>") || content.trim().toLowerCase().startsWith("<html");
    }

    if (!response.ok || isHtml) {
      if (!response.ok && response.status !== 404) {
        return { ok: false, error: `Failed to fetch cheatsheet: HTTP ${response.status}.` };
      }
      return { ok: false, error: `No local cheatsheet available for '${command}' on ${platform}.` };
    }

    return { ok: true, value: { content } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to fetch cheatsheet." };
  }
}

export interface ParsedCheatsheet {
  title: string;
  description: string[];
  moreInfo?: string;
  examples: Array<{ description: string; command: string }>;
}

export function parseCheatsheetMarkdown(input: string): ParsedCheatsheet {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  let title = "";
  const description: string[] = [];
  let moreInfo: string | undefined;
  const examples: Array<{ description: string; command: string }> = [];
  let pendingDesc = "";

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("# ")) {
      title = line.slice(2).trim();
    } else if (line.startsWith(">")) {
      const text = line.replace(/^>\s*/, "");
      const linkMatch = /More information:\s*<([^>]+)>/i.exec(text);
      if (linkMatch) {
        moreInfo = linkMatch[1];
      } else {
        description.push(text);
      }
    } else if (/^[-*]\s+/.test(line)) {
      pendingDesc = line.replace(/^[-*]\s+/, "").replace(/:$/, "");
    } else if (line.startsWith("`") && line.endsWith("`")) {
      const cmd = line.slice(1, -1);
      examples.push({ description: pendingDesc, command: cmd });
      pendingDesc = "";
    }
  }

  return { title, description, moreInfo, examples };
}

export function formatCheatsheetMarkdown(input: string): string {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const html: string[] = [];
  let listOpen = false;
  let blockquoteOpen = false;
  let paragraph: string[] = [];

  const inline = (text: string) =>
    escapeHtml(text)
      .replace(/&lt;(https?:\/\/[^&]+)&gt;/g, '<a href="$1" target="_blank" rel="noreferrer">$1</a>')
      .replace(/\{\{([^}]+)\}\}/g, '<span class="tldr-arg">$1</span>')
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${inline(paragraph.join(" "))}</p>`);
      paragraph = [];
    }
  };

  const closeList = () => {
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
  };

  const closeBlockquote = () => {
    if (blockquoteOpen) {
      html.push("</div>");
      blockquoteOpen = false;
    }
  };

  for (const line of lines) {
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    const listItem = /^[-*]\s+(.+)$/.exec(line);
    const blockquote = /^>\s*(.+)$/.exec(line);

    if (!line.trim()) {
      flushParagraph();
      closeList();
      closeBlockquote();
    } else if (heading) {
      flushParagraph();
      closeList();
      closeBlockquote();
      html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    } else if (listItem) {
      flushParagraph();
      closeBlockquote();
      if (!listOpen) {
        html.push("<ul>");
        listOpen = true;
      }
      html.push(`<li>${inline(listItem[1])}</li>`);
    } else if (blockquote) {
      flushParagraph();
      closeList();
      if (!blockquoteOpen) {
        html.push('<div class="tldr-blockquote">');
        blockquoteOpen = true;
      }
      html.push(`<p>${inline(blockquote[1])}</p>`);
    } else {
      paragraph.push(line.trim());
    }
  }

  flushParagraph();
  closeList();
  closeBlockquote();
  return html.join("\n");
}
