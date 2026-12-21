import React, { useEffect, useMemo, useState } from "react";
import { Segmented, Select } from "antd";
import JSON5 from "json5";
import { ChevronDown, ChevronRight, Download, Upload } from "lucide-react";
import type { SqlLanguage } from "sql-formatter";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { Output, SingleTransform, TextArea } from "../components/ToolChrome";
import {
  describeCron,
  formatJson,
  formatWebCode,
  formatXml,
  generateCronExpression,
  markdownToHtml,
  nextCronRuns,
  safeSql,
  sqlDialects,
  type CronFrequency,
  type WebFormatLanguage,
  type WebFormatMode,
} from "../utils";
import { jsonToGoStruct, jsonToTypeScript, jsonToZod, queryJsonPath } from "../utils-extra";
import { processSvg } from "../utils-tools";
import { jsonToJsonSchema, jsonToPydantic, jsonToRustSerde } from "../utils-pro";

/* =========================================================================
 * JSON Workbench (Format / Minify / Sort / Tree / JSONPath / TS-Zod-Go)
 * ========================================================================= */

function JsonTreeNode({ name, value, depth = 0 }: { name?: string; value: unknown; depth?: number }) {
  const [open, setOpen] = useState(depth < 2);
  const isArray = Array.isArray(value);
  const isObject = value !== null && typeof value === "object";

  if (!isObject) {
    const valType = value === null ? "null" : typeof value;
    return (
      <div className="json-tree-leaf" style={{ paddingLeft: depth * 16 }}>
        {name !== undefined && <span className="json-tree-key">{name}: </span>}
        <span className={`json-tree-${valType}`}>{JSON.stringify(value)}</span>
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div style={{ paddingLeft: depth * 16 }}>
      <button type="button" className="json-tree-toggle" onClick={() => setOpen((prev) => !prev)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        {name !== undefined && <span className="json-tree-key">{name}: </span>}
        <span className="json-tree-meta">
          {isArray ? `[${entries.length}]` : `{${entries.length}}`}
        </span>
      </button>
      {open &&
        entries.map(([k, v]) => <JsonTreeNode key={k} name={k} value={v} depth={depth + 1} />)}
    </div>
  );
}

const JSON_SAMPLE = '{\n  "name": "DevUtils",\n  "local": true,\n  "items": [\n    { "id": 1, "name": "JSON Workbench" },\n    { "id": 2, "name": "JWT Inspector" }\n  ]\n}';

export function JsonWorkbenchTool() {
  const { t } = useI18n();
  const [input, setInput] = useToolInput("json-formatter", JSON_SAMPLE);
  const [mode, setMode] = useState<"format" | "tree" | "path" | "types">("format");
  const [indent, setIndent] = useState<"2" | "4" | "tab" | "min">("2");
  const [sortKeys, setSortKeys] = useState(false);
  const [jsonPath, setJsonPath] = useState("$.items[*].name");
  const [codeTarget, setCodeTarget] = useState<"ts" | "zod" | "schema" | "go" | "pydantic" | "rust">("ts");
  const [rootName, setRootName] = useState("Root");

  const parsedTree = useMemo(() => {
    if (!input.trim()) return { ok: true as const, value: null };
    try {
      return { ok: true as const, value: JSON5.parse(input) };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "Invalid JSON." };
    }
  }, [input]);

  const result = useMemo(() => {
    if (mode === "format") {
      return formatJson(input, {
        minify: indent === "min",
        indent: indent === "tab" ? "\t" : indent === "4" ? 4 : 2,
        sortKeys,
      });
    }
    if (mode === "path") {
      return queryJsonPath(input, jsonPath);
    }
    if (mode === "types") {
      if (codeTarget === "ts") return jsonToTypeScript(input, rootName || "Root");
      if (codeTarget === "zod") return jsonToZod(input, rootName ? `${rootName[0].toLowerCase()}${rootName.slice(1)}Schema` : "rootSchema");
      if (codeTarget === "schema") return jsonToJsonSchema(input, rootName || "Root");
      if (codeTarget === "pydantic") return jsonToPydantic(input, rootName || "Root");
      if (codeTarget === "rust") return jsonToRustSerde(input, rootName || "Root");
      return jsonToGoStruct(input, rootName || "Root");
    }
    return formatJson(input);
  }, [input, mode, indent, sortKeys, jsonPath, codeTarget, rootName]);

  const downloadExt =
    mode === "types"
      ? codeTarget === "go"
        ? "types.go"
        : codeTarget === "pydantic"
          ? "models.py"
          : codeTarget === "rust"
            ? "models.rs"
            : codeTarget === "schema"
              ? "schema.json"
              : "types.ts"
      : "formatted.json";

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
            onChange={(val) => setMode(val as "format" | "tree" | "path" | "types")}
            options={[
              { value: "format", label: t("toolDetails.json.modeFormat") },
              { value: "tree", label: t("toolDetails.json.modeTree") },
              { value: "path", label: t("toolDetails.json.modePath") },
              { value: "types", label: t("toolDetails.json.modeTypes") },
            ]}
          />
        </div>

        {mode === "format" && (
          <>
            <label className="field" style={{ flex: "0 1 180px" }}>
              <span>{t("toolDetails.json.indent")}</span>
              <Select
                className="ant-control"
                size="large"
                value={indent}
                onChange={setIndent}
                options={[
                  { value: "2", label: "2 spaces" },
                  { value: "4", label: "4 spaces" },
                  { value: "tab", label: "Tab" },
                  { value: "min", label: t("common.minify") },
                ]}
              />
            </label>
            <label className="checkbox-field" style={{ alignSelf: "center", paddingTop: 18 }}>
              <input type="checkbox" checked={sortKeys} onChange={(e) => setSortKeys(e.target.checked)} />
              <span>{t("toolDetails.json.sortKeys")}</span>
            </label>
          </>
        )}

        {mode === "path" && (
          <label className="field wide-field">
            <span>JSONPath</span>
            <input
              value={jsonPath}
              onChange={(e) => setJsonPath(e.target.value)}
              placeholder={t("toolDetails.json.jsonPathPlaceholder")}
            />
          </label>
        )}

        {mode === "types" && (
          <>
            <label className="field" style={{ flex: "0 1 180px" }}>
              <span>{t("toolDetails.json.targetLanguage")}</span>
              <Select
                className="ant-control"
                size="large"
                value={codeTarget}
                onChange={setCodeTarget}
                options={[
                  { value: "ts", label: "TypeScript" },
                  { value: "zod", label: "Zod Schema" },
                  { value: "schema", label: "JSON Schema" },
                  { value: "go", label: "Go Struct" },
                  { value: "pydantic", label: "Python Pydantic" },
                  { value: "rust", label: "Rust Serde" },
                ]}
              />
            </label>
            <label className="field" style={{ flex: "0 1 200px" }}>
              <span>{t("toolDetails.json.rootName")}</span>
              <input value={rootName} onChange={(e) => setRootName(e.target.value)} placeholder="Root" />
            </label>
          </>
        )}
      </div>

      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample={JSON_SAMPLE} allowFile />
        {mode === "tree" ? (
          <div className="output-block">
            <div className="output-bar">
              <span>{t("toolDetails.json.modeTree")}</span>
            </div>
            {parsedTree.ok ? (
              <div className="rendered-preview json-tree-container">
                {parsedTree.value !== null ? <JsonTreeNode value={parsedTree.value} /> : null}
              </div>
            ) : (
              <div className="error">{parsedTree.error}</div>
            )}
          </div>
        ) : (
          <Output result={result} downloadName={downloadExt} />
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * SQL / XML / Web / Markdown / HTML Formatters & Previews
 * ========================================================================= */

export function SqlFormatterTool() {
  const { t } = useI18n();
  const sample = "select id, name, email from users where active = true order by created_at desc limit 20";
  const [dialect, setDialect] = useState<SqlLanguage>("sql");
  const [input, setInput] = useToolInput("sql-formatter", sample);
  const result = useMemo(() => safeSql(input, dialect), [input, dialect]);

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal">
        <label className="field" style={{ maxWidth: 280 }}>
          <span>SQL Dialect</span>
          <Select
            className="ant-control"
            size="large"
            showSearch
            value={dialect}
            onChange={setDialect}
            options={sqlDialects}
          />
        </label>
      </div>
      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample={sample} allowFile />
        <Output result={result} downloadName="query.sql" />
      </div>
    </div>
  );
}

export function XmlFormatterTool() {
  return (
    <SingleTransform
      toolId="xml-formatter"
      sample={'<root><item id="1">DevUtils</item></root>'}
      transform={formatXml}
      downloadName="formatted.xml"
    />
  );
}

export function WebFormatterTool() {
  const { t } = useI18n();
  const sample = '<main><h1>DevUtils</h1><button class="save">Save</button></main>';
  const [language, setLanguage] = useState<WebFormatLanguage>("html");
  const [mode, setMode] = useState<WebFormatMode>("beautify");
  const [input, setInput] = useToolInput("web-formatter", sample);
  const result = useMemo(() => formatWebCode(input, language, mode), [input, language, mode]);

  return (
    <div>
      <div className="options-panel horizontal-wrap">
        <div className="option-item">
          <span className="option-label">Language</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={language}
            onChange={(value) => setLanguage(value as WebFormatLanguage)}
            options={[
              { value: "html", label: "HTML" },
              { value: "css", label: "CSS" },
              { value: "javascript", label: "JS" },
            ]}
          />
        </div>
        <div className="option-item">
          <span className="option-label">Mode</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={mode}
            onChange={(value) => setMode(value as WebFormatMode)}
            options={[
              { value: "beautify", label: t("common.beautify") },
              { value: "minify", label: t("common.minify") },
            ]}
          />
        </div>
      </div>
      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample={sample} allowFile />
        <Output result={result} />
      </div>
    </div>
  );
}

export function MarkdownPreviewTool() {
  const { t } = useI18n();
  const sample =
    "# DevUtils Web\n\nRender **Markdown** locally with `code`, ~~strikethrough~~, quotes, tables, and code blocks.\n\n> Runs 100% locally in your browser.\n\n```ts\nconst ok = true;\n```\n\n| Feature | Local |\n| --- | --- |\n| Preview | Yes |\n| HTML Export | Yes |";
  const [input, setInput] = useToolInput("markdown-preview", sample);
  const html = useMemo(() => markdownToHtml(input), [input]);

  return (
    <div className="tool-grid two">
      <TextArea label="Markdown" value={input} setValue={setInput} sample={sample} allowFile />
      <div className="preview-stack">
        <div className="output-block">
          <div className="output-bar">
            <span>{t("common.preview")}</span>
          </div>
          <div className="rendered-preview markdown-preview" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
        <Output label="HTML" result={{ ok: true, value: html }} downloadName="preview.html" />
      </div>
    </div>
  );
}

export function HtmlPreviewTool() {
  const { t } = useI18n();
  const sample = '<!doctype html>\n<html>\n  <body>\n    <h1>DevUtils Web</h1>\n    <button>Preview</button>\n  </body>\n</html>';
  const [input, setInput] = useToolInput("html-preview", sample);

  return (
    <div className="tool-grid two">
      <TextArea label="HTML" value={input} setValue={setInput} sample={sample} allowFile />
      <div className="output-block">
        <div className="output-bar">
          <span>{t("common.preview")}</span>
        </div>
        <iframe className="html-preview-frame" sandbox="" srcDoc={input} title="HTML preview" />
      </div>
    </div>
  );
}

/* =========================================================================
 * Cron Job Parser & Builder (Fixed Hour/Intervals + i18n + Next Runs)
 * ========================================================================= */

const cronFrequencyOptions: Array<{ value: CronFrequency; label: string }> = [
  { value: "minutes", label: "Every N minutes" },
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

const hourlyTypeOptions = [
  { value: "everyHour", label: "Every hour" },
  { value: "everyXHours", label: "Every N hours" },
];

const dailyTypeOptions = [
  { value: "everyDay", label: "Every day" },
  { value: "everyXDays", label: "Every N days" },
  { value: "weekday", label: "Every weekday (Mon-Fri)" },
];

const monthlyTypeOptions = [
  { value: "everyMonth", label: "Every month" },
  { value: "everyXMonths", label: "Every N months" },
];

const monthOptions = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
].map((label, idx) => ({ value: idx + 1, label }));

const weekdays = [
  { label: "Su", value: 0 },
  { label: "Mo", value: 1 },
  { label: "Tu", value: 2 },
  { label: "We", value: 3 },
  { label: "Th", value: 4 },
  { label: "Fr", value: 5 },
  { label: "Sa", value: 6 },
];

export function CronTool() {
  const { t, locale } = useI18n();
  const [cronInput, setCronInput] = useToolInput("cron-job-parser", "*/15 9-17 * * 1-5");
  const [frequency, setFrequency] = useState<CronFrequency>("daily");
  const [minuteInterval, setMinuteInterval] = useState(15);
  const [hourInterval, setHourInterval] = useState(2);
  const [dayInterval, setDayInterval] = useState(2);
  const [monthInterval, setMonthInterval] = useState(2);
  const [minute, setMinute] = useState(0);
  const [hour, setHour] = useState(9);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1]);
  const [month, setMonth] = useState(1);
  const [dailyType, setDailyType] = useState<"everyDay" | "everyXDays" | "weekday">("everyDay");
  const [hourlyType, setHourlyType] = useState<"everyHour" | "everyXHours">("everyHour");
  const [monthlyType, setMonthlyType] = useState<"everyMonth" | "everyXMonths">("everyMonth");

  const activeInterval =
    frequency === "minutes"
      ? minuteInterval
      : frequency === "hourly"
        ? hourInterval
        : frequency === "daily"
          ? dayInterval
          : monthInterval;

  const generated = useMemo(
    () =>
      generateCronExpression({
        frequency,
        interval: activeInterval,
        minute,
        hour,
        dayOfMonth,
        daysOfWeek,
        month,
        dailyType,
        hourlyType,
        monthlyType,
      }),
    [frequency, activeInterval, minute, hour, dayOfMonth, daysOfWeek, month, dailyType, hourlyType, monthlyType]
  );

  const parseResult = useMemo(() => describeCron(cronInput, locale), [cronInput, locale]);
  const generatedDescription = useMemo(
    () => (generated.ok ? describeCron(generated.value, locale) : generated),
    [generated, locale]
  );

  const generatedOutput = generated.ok
    ? {
        ok: true as const,
        value: `${generated.value}\n\n${generatedDescription.ok ? generatedDescription.value : generatedDescription.error}`,
      }
    : generated;

  const upcomingRuns = useMemo(() => {
    const runs = nextCronRuns(cronInput, 8);
    if (!runs.ok) return runs;
    if (!runs.value.length) return { ok: true as const, value: "No upcoming runs found within the next 5 years." };
    const lines = runs.value.map(
      (date, idx) => `${String(idx + 1).padStart(2, " ")}. ${date.toLocaleString()}   (${date.toISOString()})`
    );
    return { ok: true as const, value: lines.join("\n") };
  }, [cronInput]);

  return (
    <div className="stacked-tool">
      <div className="cron-layout">
        <div className="cron-cell">
          <div className="field-header">
            <span>{t("toolDetails.cron.buildExpression")}</span>
          </div>
          <div className="controls-panel cron-controls">
            <div className="options-row">
              <label className="field">
                <span>{t("toolDetails.cron.schedule")}</span>
                <Select
                  className="ant-control"
                  size="large"
                  value={frequency}
                  onChange={setFrequency}
                  options={cronFrequencyOptions}
                />
              </label>

              {frequency === "hourly" && (
                <label className="field">
                  <span>Hourly Type</span>
                  <Select
                    className="ant-control"
                    size="large"
                    value={hourlyType}
                    onChange={(val) => setHourlyType(val as "everyHour" | "everyXHours")}
                    options={hourlyTypeOptions}
                  />
                </label>
              )}
              {frequency === "hourly" && hourlyType === "everyXHours" && (
                <label className="field" style={{ flex: "1 1 100px", maxWidth: "120px" }}>
                  <span>{t("toolDetails.cron.interval")}</span>
                  <input type="number" min={1} max={23} value={hourInterval} onChange={(event) => setHourInterval(Number(event.target.value))} />
                </label>
              )}

              {frequency === "daily" && (
                <label className="field">
                  <span>Daily Type</span>
                  <Select
                    className="ant-control"
                    size="large"
                    value={dailyType}
                    onChange={(val) => setDailyType(val as "everyDay" | "everyXDays" | "weekday")}
                    options={dailyTypeOptions}
                  />
                </label>
              )}
              {frequency === "daily" && dailyType === "everyXDays" && (
                <label className="field" style={{ flex: "1 1 100px", maxWidth: "120px" }}>
                  <span>{t("toolDetails.cron.interval")}</span>
                  <input type="number" min={1} max={30} value={dayInterval} onChange={(event) => setDayInterval(Number(event.target.value))} />
                </label>
              )}

              {frequency === "monthly" && (
                <label className="field">
                  <span>Monthly Type</span>
                  <Select
                    className="ant-control"
                    size="large"
                    value={monthlyType}
                    onChange={(val) => setMonthlyType(val as "everyMonth" | "everyXMonths")}
                    options={monthlyTypeOptions}
                  />
                </label>
              )}
              {frequency === "monthly" && monthlyType === "everyXMonths" && (
                <label className="field" style={{ flex: "1 1 100px", maxWidth: "120px" }}>
                  <span>{t("toolDetails.cron.interval")}</span>
                  <input type="number" min={1} max={11} value={monthInterval} onChange={(event) => setMonthInterval(Number(event.target.value))} />
                </label>
              )}

              {frequency === "yearly" && (
                <label className="field">
                  <span>{t("toolDetails.cron.month")}</span>
                  <Select
                    className="ant-control"
                    size="large"
                    value={month}
                    onChange={setMonth}
                    options={monthOptions}
                  />
                </label>
              )}

              {frequency === "minutes" && (
                <label className="field" style={{ flex: "1 1 100px", maxWidth: "120px" }}>
                  <span>{t("toolDetails.cron.interval")}</span>
                  <input type="number" min={1} max={59} value={minuteInterval} onChange={(event) => setMinuteInterval(Number(event.target.value))} />
                </label>
              )}

              {frequency !== "minutes" && (
                <label className="field" style={{ flex: "1 1 100px", maxWidth: "120px" }}>
                  <span>{t("toolDetails.cron.minute")}</span>
                  <input type="number" min={0} max={59} value={minute} onChange={(event) => setMinute(Number(event.target.value))} />
                </label>
              )}

              {/* Fixed: Always show Hour for daily (including weekday!), weekly, monthly, yearly */}
              {["daily", "weekly", "monthly", "yearly"].includes(frequency) && (
                <label className="field" style={{ flex: "1 1 100px", maxWidth: "120px" }}>
                  <span>{t("toolDetails.cron.hour")}</span>
                  <input type="number" min={0} max={23} value={hour} onChange={(event) => setHour(Number(event.target.value))} />
                </label>
              )}

              {(frequency === "monthly" || frequency === "yearly") && (
                <label className="field" style={{ flex: "1 1 100px", maxWidth: "120px" }}>
                  <span>{t("toolDetails.cron.day")}</span>
                  <input type="number" min={1} max={31} value={dayOfMonth} onChange={(event) => setDayOfMonth(Number(event.target.value))} />
                </label>
              )}

              {frequency === "weekly" && (
                <div className="field" style={{ flex: "2 1 300px" }}>
                  <span>{t("toolDetails.cron.weekdays")}</span>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                    {weekdays.map((day) => {
                      const active = daysOfWeek.includes(day.value);
                      return (
                        <button
                          key={day.value}
                          type="button"
                          className={`weekday-chip ${active ? "active" : ""}`}
                          onClick={() => {
                            if (active) {
                              if (daysOfWeek.length > 1) {
                                setDaysOfWeek(daysOfWeek.filter((d) => d !== day.value));
                              }
                            } else {
                              setDaysOfWeek([...daysOfWeek, day.value].sort((a, b) => a - b));
                            }
                          }}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              className="primary-action flush"
              disabled={!generated.ok}
              onClick={() => generated.ok && setCronInput(generated.value)}
            >
              {t("toolDetails.cron.useExpression")}
            </button>
          </div>
        </div>
        <div className="cron-cell">
          <label className="field cron-expression-field cron-expression-card">
            <div className="field-header">
              <span>{t("toolDetails.cron.parseExpression")}</span>
            </div>
            <textarea
              className="cron-expression-input"
              value={cronInput}
              onChange={(event) => setCronInput(event.target.value)}
              spellCheck={false}
            />
          </label>
        </div>
        <div className="cron-cell">
          <Output label={t("toolDetails.cron.generatedExpression")} result={generatedOutput} />
        </div>
        <div className="cron-cell">
          <Output label={t("toolDetails.cron.description")} result={parseResult} />
        </div>
      </div>

      <div className="compact-output">
        <Output label={t("toolDetails.cron.nextRuns")} result={upcomingRuns} showChain={false} />
      </div>
    </div>
  );
}

/* =========================================================================
 * SVG Optimizer, Live Preview, CSS Data URI & React JSX
 * ========================================================================= */

const SVG_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- DevUtils sample icon -->
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#45f0d1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
</svg>`;

export function SvgTools() {
  const { t } = useI18n();
  const [input, setInput] = useToolInput("svg-tools", SVG_SAMPLE);
  const [componentName, setComponentName] = useState("BoltIcon");
  const [tab, setTab] = useState<"optimized" | "dataUri" | "jsx">("optimized");
  const [bgMode, setBgMode] = useState<"checker" | "dark" | "light">("checker");

  const result = useMemo(() => processSvg(input, componentName), [input, componentName]);

  const activeOutput = result.ok
    ? tab === "optimized"
      ? result.value.optimized
      : tab === "dataUri"
        ? `/* Data URI */\n${result.value.dataUri}\n\n/* CSS */\n${result.value.cssBackground}`
        : result.value.jsx
    : "";

  return (
    <div className="stacked-tool">
      <div className="options-panel horizontal-wrap">
        <div className="option-item">
          <span className="option-label">Export</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={tab}
            onChange={(val) => setTab(val as typeof tab)}
            options={[
              { value: "optimized", label: t("toolDetails.svg.optimized") },
              { value: "dataUri", label: t("toolDetails.svg.dataUri") },
              { value: "jsx", label: t("toolDetails.svg.jsx") },
            ]}
          />
        </div>
        <div className="option-item" style={{ maxWidth: 260 }}>
          <span className="option-label">{t("toolDetails.svg.bgToggle")}</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={bgMode}
            onChange={(val) => setBgMode(val as typeof bgMode)}
            options={[
              { value: "checker", label: "Grid" },
              { value: "dark", label: t("common.dark") },
              { value: "light", label: t("common.light") },
            ]}
          />
        </div>
        {tab === "jsx" && (
          <label className="field" style={{ flex: "0 1 200px" }}>
            <span>{t("toolDetails.svg.componentName")}</span>
            <input value={componentName} onChange={(e) => setComponentName(e.target.value)} placeholder="BoltIcon" />
          </label>
        )}
        {result.ok && result.value.originalBytes > 0 && (
          <span className="status-pill badge-success" style={{ alignSelf: "center" }}>
            {result.value.originalBytes} B → {result.value.optimizedBytes} B ({result.value.savedPercent} saved)
          </span>
        )}
      </div>

      <div className="tool-grid two">
        <TextArea label="SVG" value={input} setValue={setInput} sample={SVG_SAMPLE} allowFile />
        <div className="preview-stack">
          <div className="output-block">
            <div className="output-bar">
              <span>{t("common.preview")}</span>
            </div>
            <div className={`svg-preview-box svg-bg-${bgMode}`}>
              {result.ok && result.value.dataUri ? (
                <img src={result.value.dataUri} alt="SVG preview" />
              ) : (
                <span className="qr-placeholder-text">{result.ok ? "Paste SVG markup" : result.error}</span>
              )}
            </div>
          </div>
          <Output
            label={tab === "jsx" ? t("toolDetails.svg.jsx") : tab === "dataUri" ? t("toolDetails.svg.dataUri") : t("toolDetails.svg.optimized")}
            result={result.ok ? { ok: true, value: activeOutput } : result}
            downloadName={tab === "jsx" ? `${componentName || "Icon"}.tsx` : "optimized.svg"}
          />
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * Local Image Converter & Compressor (HTML5 Canvas)
 * ========================================================================= */

export function ImageTools() {
  const { t } = useI18n();
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceMeta, setSourceMeta] = useState<{ width: number; height: number; size: number; name: string } | null>(null);
  const [format, setFormat] = useState<"image/webp" | "image/jpeg" | "image/png">("image/webp");
  const [quality, setQuality] = useState(82);
  const [maxWidth, setMaxWidth] = useState(0);
  const [outputInfo, setOutputInfo] = useState<{ url: string; size: number; width: number; height: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (!sourceFile) return;
    let canceled = false;
    let createdOutUrl: string | null = null;
    const srcUrl = URL.createObjectURL(sourceFile);

    const process = async () => {
      try {
        const img = new Image();
        img.src = srcUrl;
        await img.decode();
        if (canceled) return;

        setSourceMeta({ width: img.naturalWidth, height: img.naturalHeight, size: sourceFile.size, name: sourceFile.name });

        let targetW = img.naturalWidth;
        let targetH = img.naturalHeight;
        if (maxWidth > 0 && targetW > maxWidth) {
          targetH = Math.round((targetH * maxWidth) / targetW);
          targetW = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable.");
        if (format === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, format, format === "image/png" ? undefined : quality / 100)
        );
        if (!blob || canceled) return;

        createdOutUrl = URL.createObjectURL(blob);
        setOutputInfo((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url: createdOutUrl!, size: blob.size, width: targetW, height: targetH };
        });
        setError(null);
      } catch (err) {
        if (!canceled) setError(err instanceof Error ? err.message : "Failed to process image.");
      } finally {
        URL.revokeObjectURL(srcUrl);
      }
    };

    process();
    return () => {
      canceled = true;
      if (createdOutUrl) URL.revokeObjectURL(createdOutUrl);
    };
  }, [sourceFile, format, quality, maxWidth]);

  const ext = format === "image/webp" ? "webp" : format === "image/jpeg" ? "jpg" : "png";
  const baseName = sourceMeta?.name.replace(/\.[^.]+$/, "") || "image";
  const savedPct =
    sourceMeta && outputInfo && sourceMeta.size > 0
      ? `${((1 - outputInfo.size / sourceMeta.size) * 100).toFixed(1)}%`
      : "";

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal">
        <label className="field" style={{ flex: "0 1 180px" }}>
          <span>{t("toolDetails.imageTools.format")}</span>
          <Select
            className="ant-control"
            size="large"
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/webp", label: "WebP (Smallest)" },
              { value: "image/jpeg", label: "JPEG" },
              { value: "image/png", label: "PNG (Lossless)" },
            ]}
          />
        </label>
        <label className="field" style={{ flex: "1 1 200px" }}>
          <span>{t("toolDetails.imageTools.quality")} ({quality}%)</span>
          <input
            type="range"
            min={10}
            max={100}
            value={quality}
            disabled={format === "image/png"}
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </label>
        <label className="field" style={{ flex: "0 1 200px" }}>
          <span>{t("toolDetails.imageTools.maxWidth")}</span>
          <input
            type="number"
            min={0}
            max={8192}
            value={maxWidth}
            onChange={(e) => setMaxWidth(Math.max(0, Number(e.target.value) || 0))}
          />
        </label>
      </div>

      {error && <div className="error compact-error">{error}</div>}

      <div className="tool-grid two">
        <div className="field">
          <div className="field-header">
            <span>{t("common.input")}</span>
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
              const file = e.dataTransfer.files?.[0];
              if (file) setSourceFile(file);
            }}
          >
            <input
              type="file"
              id="image-tools-input"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setSourceFile(file);
                e.target.value = "";
              }}
            />
            <label htmlFor="image-tools-input" className="qr-upload-label">
              <Upload size={38} className="upload-icon" />
              <strong>{t("toolDetails.imageTools.dropTitle")}</strong>
              <span>{t("toolDetails.imageTools.dropSubtitle")}</span>
              {sourceMeta && (
                <em className="file-name-tag">
                  {sourceMeta.name} ({sourceMeta.width}×{sourceMeta.height}, {(sourceMeta.size / 1024).toFixed(1)} KB)
                </em>
              )}
            </label>
          </div>
        </div>

        <div className="output-block">
          <div className="output-bar">
            <span>
              {t("common.output")}
              {outputInfo ? ` — ${outputInfo.width}×${outputInfo.height}, ${(outputInfo.size / 1024).toFixed(1)} KB (${savedPct} saved)` : ""}
            </span>
            {outputInfo && (
              <a className="icon-button" href={outputInfo.url} download={`${baseName}.${ext}`} title={t("toolDetails.imageTools.downloadCompressed")}>
                <Download size={16} />
              </a>
            )}
          </div>
          <div className="svg-preview-box svg-bg-checker" style={{ minHeight: 520 }}>
            {outputInfo ? (
              <img src={outputInfo.url} alt="Compressed preview" style={{ maxHeight: 460 }} />
            ) : (
              <span className="qr-placeholder-text">{t("toolDetails.imageTools.dropTitle")}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
