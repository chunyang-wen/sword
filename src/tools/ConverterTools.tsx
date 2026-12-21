import React, { useMemo, useState } from "react";
import { DatePicker, Input, Segmented, Select, TimePicker } from "antd";
import dayjs from "dayjs";
import { ArrowLeftRight, Clock } from "lucide-react";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { CopyButton, DualTransform, Output, StructuredTool, TextArea } from "../components/ToolChrome";
import {
  colorInfo,
  convertBase,
  convertUnit,
  csvToJson,
  dateFields,
  jsonToCsv,
  jsonToYaml,
  unitNames,
  yamlToJson,
  type UnitCategory,
} from "../utils";
import {
  byteUnits,
  convertByteSize,
  exportEnv,
  jsonToEnv,
  jsonToXml,
  xmlToJson,
  type ByteUnit,
  type EnvExportFormat,
} from "../utils-tools";
import {
  generateColorShades,
  jsonToToml,
  parseHexRgb,
  rgbToCmyk,
  simulateColorBlindness,
  tomlToJson,
  wcagContrast,
} from "../utils-pro";

const baseOptions = [
  { value: "10", label: "Dec" },
  { value: "16", label: "Hex" },
  { value: "8", label: "Oct" },
  { value: "2", label: "Bin" },
];

const unitCategoryOptions: Array<{ value: UnitCategory; label: string }> = [
  { value: "length", label: "Length" },
  { value: "mass", label: "Mass" },
  { value: "temperature", label: "Temperature" },
  { value: "area", label: "Area" },
  { value: "volume", label: "Volume" },
];

const COMMON_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Asia/Kolkata",
  "Australia/Sydney",
];

function formatDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTimeInput(date: Date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function JsonYamlTool() {
  return (
    <DualTransform
      toolId="json-yaml"
      titleA="JSON"
      titleB="YAML"
      sample='{"name":"DevUtils","local":true}'
      toB={jsonToYaml}
      toA={yamlToJson}
    />
  );
}

export function JsonCsvTool() {
  return (
    <DualTransform
      toolId="json-csv"
      titleA="JSON"
      titleB="CSV"
      sample='[{"name":"Ada","role":"engineer"},{"name":"Linus","role":"maintainer"}]'
      toB={jsonToCsv}
      toA={csvToJson}
    />
  );
}

export function NumberBaseTool() {
  const [base, setBase] = useState("10");
  const [input, setInput] = useToolInput("number-base", "255");
  const result = useMemo(() => convertBase(input, Number(base)), [input, base]);

  return (
    <StructuredTool
      controls={
        <div className="controls-panel horizontal">
          <label className="field segmented-field">
            <span>Base</span>
            <Segmented
              className="ant-control compact-segmented"
              block
              size="large"
              value={base}
              onChange={(value) => setBase(String(value))}
              options={baseOptions}
            />
          </label>
        </div>
      }
      input={input}
      setInput={setInput}
      sample="255"
      result={result.ok ? { ok: true, value: JSON.stringify(result.value, null, 2) } : result}
    />
  );
}

export function DateTool() {
  const { t } = useI18n();
  const localTz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const now = useMemo(() => new Date(), []);
  const [date, setDate] = useState(() => formatDateInput(now));
  const [time, setTime] = useState(() => formatTimeInput(now));
  const [customInput, setCustomInput] = useToolInput("date-converter", "");
  const [timeZone, setTimeZone] = useState(localTz);

  const tzOptions = useMemo(() => {
    const zones = Array.from(new Set([localTz, ...COMMON_TIMEZONES]));
    return zones.map((tz) => ({ value: tz, label: tz === localTz ? `${tz} (Local)` : tz }));
  }, [localTz]);

  const dateValue = useMemo(() => dayjs(date), [date]);
  const timeValue = useMemo(() => dayjs(`2000-01-01T${time || "00:00"}`), [time]);
  const selectedInput = customInput.trim() || `${date}T${time || "00:00"}`;
  const result = useMemo(() => dateFields(selectedInput, { timeZone }), [selectedInput, timeZone]);

  const setToNow = () => {
    const current = new Date();
    setDate(formatDateInput(current));
    setTime(formatTimeInput(current));
    setCustomInput("");
  };

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal">
        <label className="field">
          <span>{t("toolDetails.date.date")}</span>
          <DatePicker
            className="ant-control"
            size="large"
            value={dateValue}
            format="YYYY-MM-DD"
            allowClear={false}
            onChange={(value) => {
              if (value) {
                setDate(value.format("YYYY-MM-DD"));
                if (customInput) setCustomInput("");
              }
            }}
          />
        </label>
        <label className="field">
          <span>{t("toolDetails.date.time")}</span>
          <TimePicker
            className="ant-control"
            size="large"
            value={timeValue}
            format="HH:mm"
            allowClear={false}
            onChange={(value) => {
              if (value) {
                setTime(value.format("HH:mm"));
                if (customInput) setCustomInput("");
              }
            }}
          />
        </label>
        <label className="field">
          <span>{t("toolDetails.date.timeZone")}</span>
          <Select
            className="ant-control"
            size="large"
            showSearch
            value={timeZone}
            onChange={setTimeZone}
            options={tzOptions}
          />
        </label>
        <label className="field wide-field">
          <span>{t("toolDetails.date.timestampInput")}</span>
          <Input
            className="ant-control"
            size="large"
            value={customInput}
            onChange={(event) => setCustomInput(event.target.value)}
            placeholder="1716220800, -86400, 1716220800000, ISO 8601"
          />
        </label>
        <button type="button" className="secondary-action" style={{ height: 44 }} onClick={setToNow}>
          <Clock size={15} /> {t("toolDetails.date.nowButton")}
        </button>
      </div>
      <Output result={result.ok ? { ok: true, value: JSON.stringify(result.value, null, 2) } : result} />
    </div>
  );
}

export function UnitTool() {
  const { t } = useI18n();
  const [category, setCategory] = useState<UnitCategory>("length");
  const names = useMemo(() => unitNames(category), [category]);
  const [from, setFrom] = useState(names[0]);
  const [to, setTo] = useState(names[1]);
  const [input, setInput] = useToolInput("unit-converter", "1");

  const handleCategoryChange = (nextCategory: UnitCategory) => {
    const nextUnits = unitNames(nextCategory);
    setCategory(nextCategory);
    setFrom(nextUnits[0]);
    setTo(nextUnits[1]);
  };

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
  };

  const result = useMemo(() => convertUnit(input, category, from, to), [input, category, from, to]);

  return (
    <StructuredTool
      controls={
        <div className="controls-panel horizontal">
          <label className="field">
            <span>Category</span>
            <Select
              className="ant-control"
              size="large"
              value={category}
              onChange={handleCategoryChange}
              options={unitCategoryOptions}
            />
          </label>
          <label className="field">
            <span>From</span>
            <Select
              className="ant-control"
              size="large"
              value={from}
              onChange={setFrom}
              options={names.map((name) => ({ value: name, label: name }))}
            />
          </label>
          <button type="button" className="secondary-action" style={{ height: 44 }} onClick={handleSwap} title={t("common.swap")}>
            <ArrowLeftRight size={16} />
          </button>
          <label className="field">
            <span>To</span>
            <Select
              className="ant-control"
              size="large"
              value={to}
              onChange={setTo}
              options={names.map((name) => ({ value: name, label: name }))}
            />
          </label>
        </div>
      }
      input={input}
      setInput={setInput}
      sample="1"
      result={result}
    />
  );
}

export function ColorConverterTool() {
  const [input, setInput] = useToolInput("color-converter", "#45f0d1");
  const [bgHex, setBgHex] = useState("#0b0e0f");
  const result = useMemo(() => colorInfo(input), [input]);

  const activeHex = result.ok ? result.value.css : "#45f0d1";
  const rgb = useMemo(() => parseHexRgb(activeHex), [activeHex]);
  const cmyk = rgb ? rgbToCmyk(rgb[0], rgb[1], rgb[2]) : "";
  const contrast = useMemo(() => wcagContrast(activeHex, bgHex), [activeHex, bgHex]);
  const shades = useMemo(() => generateColorShades(activeHex), [activeHex]);
  const blindness = useMemo(() => simulateColorBlindness(activeHex), [activeHex]);

  const fullOutput = result.ok
    ? `${result.value.output}${cmyk ? `\nCMYK: ${cmyk}` : ""}`
    : "";

  return (
    <div className="stacked-tool">
      <div className="tool-grid two">
        <div className="options-block">
          <div className="field-header">
            <span>Color</span>
          </div>
          <div className="options-container">
            <div className="options-row">
              <label className="field wide-field">
                <span>HEX, RGB, or HSL</span>
                <input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="#45f0d1, rgb(69,240,209), hsl(170,86%,61%)"
                />
              </label>
              <label className="field" style={{ flex: "0 0 68px" }}>
                <span>Picker</span>
                <input
                  type="color"
                  value={activeHex}
                  onChange={(event) => setInput(event.target.value.toUpperCase())}
                  style={{ padding: 4, height: 44, cursor: "pointer" }}
                />
              </label>
            </div>
            <div className="color-preview" style={{ background: result.ok ? activeHex : "transparent" }} />
          </div>
        </div>
        <Output result={result.ok ? { ok: true, value: fullOutput } : result} />
      </div>

      {/* WCAG 2.1 Contrast Checker */}
      <div className="options-panel">
        <div className="field-header">
          <span>WCAG 2.1 Contrast Checker</span>
        </div>
        <div className="options-row">
          <label className="field" style={{ flex: "1 1 180px" }}>
            <span>Foreground (Text)</span>
            <input value={activeHex} readOnly />
          </label>
          <label className="field" style={{ flex: "1 1 180px" }}>
            <span>Background</span>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={bgHex} onChange={(e) => setBgHex(e.target.value)} placeholder="#0b0e0f" />
              <input
                type="color"
                value={parseHexRgb(bgHex) ? bgHex : "#0b0e0f"}
                onChange={(e) => setBgHex(e.target.value)}
                style={{ width: 48, padding: 4, height: 44, cursor: "pointer" }}
              />
            </div>
          </label>
          {contrast.ok && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span className="status-pill badge-neutral">Ratio {contrast.value.ratio}:1</span>
              <span className={`status-pill ${contrast.value.aaNormal ? "badge-success" : "badge-danger"}`}>
                AA Normal {contrast.value.aaNormal ? "PASS" : "FAIL"}
              </span>
              <span className={`status-pill ${contrast.value.aaLarge ? "badge-success" : "badge-danger"}`}>
                AA Large {contrast.value.aaLarge ? "PASS" : "FAIL"}
              </span>
              <span className={`status-pill ${contrast.value.aaaNormal ? "badge-success" : "badge-danger"}`}>
                AAA Normal {contrast.value.aaaNormal ? "PASS" : "FAIL"}
              </span>
            </div>
          )}
        </div>
        <div className="contrast-sample-card" style={{ background: bgHex, color: activeHex }}>
          <strong>Large Heading Preview (24px Bold)</strong>
          <p>The quick brown fox jumps over the lazy dog — 14px body contrast test.</p>
        </div>
      </div>

      {/* Shade Palette & Color Blindness Simulation */}
      {shades.length > 0 && (
        <div className="tool-grid two">
          <div className="options-panel" style={{ marginBottom: 0 }}>
            <div className="field-header">
              <span>Shade Ramp (50 – 950)</span>
            </div>
            <div className="shade-ramp">
              {shades.map((s) => (
                <div key={s.step} className="shade-chip">
                  <div className="shade-swatch" style={{ background: s.hex }} />
                  <span>{s.step}</span>
                  <code>{s.hex}</code>
                  <CopyButton value={s.hex} />
                </div>
              ))}
            </div>
          </div>

          <div className="options-panel" style={{ marginBottom: 0 }}>
            <div className="field-header">
              <span>Color Blindness Simulation</span>
            </div>
            <div className="blindness-grid">
              {blindness.map((item) => (
                <div key={item.label} className="blindness-card">
                  <div className="blindness-swatch" style={{ background: item.hex }} />
                  <div>
                    <strong>{item.label}</strong>
                    <code>{item.hex}</code>
                  </div>
                  <CopyButton value={item.hex} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function JsonTomlTool() {
  return (
    <DualTransform
      toolId="json-toml"
      titleA="JSON"
      titleB="TOML"
      sample={'{\n  "package": {\n    "name": "devutils",\n    "version": "1.0.0",\n    "local": true\n  },\n  "server": {\n    "host": "127.0.0.1",\n    "ports": [8080, 8443]\n  }\n}'}
      toB={jsonToToml}
      toA={tomlToJson}
    />
  );
}

export function JsonXmlTool() {
  return (
    <DualTransform
      toolId="json-xml"
      titleA="JSON"
      titleB="XML"
      sample='{"project":{"@id":"1","name":"DevUtils","local":true,"tools":["JSON","XML","YAML"]}}'
      toB={(val) => jsonToXml(val)}
      toA={xmlToJson}
    />
  );
}

const ENV_SAMPLE = `# Application configuration
NODE_ENV=production
PORT=8080
DATABASE_URL="postgres://admin:super_secret_pw@db.internal:5432/app"
API_KEY=sk_live_9876543210abcdef`;

export function EnvConverterTool() {
  const { t } = useI18n();
  const [mode, setMode] = useState<"from-env" | "from-json">("from-env");
  const [format, setFormat] = useState<EnvExportFormat>("json");
  const [resourceName, setResourceName] = useState("app-config");
  const [envInput, setEnvInput] = useToolInput("env-converter", ENV_SAMPLE);
  const [jsonInput, setJsonInput] = useState('{\n  "NODE_ENV": "production",\n  "PORT": "8080",\n  "API_KEY": "secret"\n}');

  const result = useMemo(() => {
    if (mode === "from-json") return jsonToEnv(jsonInput);
    return exportEnv(envInput, format, resourceName);
  }, [mode, envInput, jsonInput, format, resourceName]);

  const downloadExt =
    mode === "from-json"
      ? ".env"
      : format === "json"
        ? "env.json"
        : format === "shell"
          ? "env.sh"
          : format === "masked"
            ? ".env.example"
            : format === "docker-flags"
              ? "docker-env.txt"
              : "config.yaml";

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
            onChange={(val) => setMode(val as "from-env" | "from-json")}
            options={[
              { value: "from-env", label: t("toolDetails.env.modeFromEnv") },
              { value: "from-json", label: t("toolDetails.env.modeFromJson") },
            ]}
          />
        </div>
        {mode === "from-env" && (
          <>
            <label className="field" style={{ flex: "1 1 220px" }}>
              <span>{t("toolDetails.env.format")}</span>
              <Select
                className="ant-control"
                size="large"
                value={format}
                onChange={setFormat}
                options={[
                  { value: "json", label: "JSON Object" },
                  { value: "masked", label: "Masked .env (Redact Secrets)" },
                  { value: "shell", label: "Shell export statements" },
                  { value: "docker-flags", label: "docker run -e flags" },
                  { value: "docker-compose", label: "docker-compose environment" },
                  { value: "k8s-configmap", label: "Kubernetes ConfigMap YAML" },
                  { value: "k8s-secret", label: "Kubernetes Secret YAML (Base64)" },
                ]}
              />
            </label>
            {(format === "k8s-configmap" || format === "k8s-secret") && (
              <label className="field" style={{ flex: "0 1 200px" }}>
                <span>{t("toolDetails.env.resourceName")}</span>
                <input value={resourceName} onChange={(e) => setResourceName(e.target.value)} placeholder="app-config" />
              </label>
            )}
          </>
        )}
      </div>

      <div className="tool-grid two">
        {mode === "from-env" ? (
          <TextArea label=".env" value={envInput} setValue={setEnvInput} sample={ENV_SAMPLE} allowFile />
        ) : (
          <TextArea label="JSON" value={jsonInput} setValue={setJsonInput} allowFile />
        )}
        <Output result={result} downloadName={downloadExt} />
      </div>
    </div>
  );
}

export function ByteSizeTool() {
  const { t } = useI18n();
  const [value, setValue] = useToolInput("byte-size-converter", "1024");
  const [unit, setUnit] = useState<ByteUnit>("MiB");
  const result = useMemo(() => convertByteSize(value, unit), [value, unit]);

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal">
        <label className="field wide-field">
          <span>{t("toolDetails.byteSize.value")}</span>
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="1024" />
        </label>
        <label className="field" style={{ flex: "0 1 180px" }}>
          <span>{t("toolDetails.byteSize.unit")}</span>
          <Select
            className="ant-control"
            size="large"
            value={unit}
            onChange={setUnit}
            options={byteUnits.map((u) => ({ value: u, label: u }))}
          />
        </label>
      </div>

      {!result.ok ? (
        <div className="error compact-error">{result.error}</div>
      ) : (
        <>
          <div className="tool-grid two">
            <Output
              label={t("toolDetails.byteSize.siUnits")}
              result={{
                ok: true,
                value: Object.entries({ bits: result.value.bits, ...result.value.si })
                  .map(([k, v]) => `${k.padEnd(5, " ")} ${v}`)
                  .join("\n"),
              }}
              showChain={false}
            />
            <Output
              label={t("toolDetails.byteSize.iecUnits")}
              result={{
                ok: true,
                value: Object.entries(result.value.iec)
                  .map(([k, v]) => `${k.padEnd(5, " ")} ${v}`)
                  .join("\n"),
              }}
              showChain={false}
            />
          </div>
          <div className="compact-output">
            <Output
              label={t("toolDetails.byteSize.transferTimes")}
              result={{
                ok: true,
                value: result.value.transfers.map((tr) => `${tr.speed.padEnd(28, " ")} ${tr.time}`).join("\n"),
              }}
              showChain={false}
            />
          </div>
        </>
      )}
    </div>
  );
}
