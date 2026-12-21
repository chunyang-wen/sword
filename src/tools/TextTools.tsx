import React, { useMemo, useState } from "react";
import { Segmented } from "antd";
import { Download } from "lucide-react";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { CopyButton, Output, TextArea, downloadFile } from "../components/ToolChrome";
import {
  diffLineRows,
  diffTextChunks,
  diffUnified,
  inspectString,
  regexInspect,
  textToolkit,
  type DiffChunk,
} from "../utils";
import { convertAllCases } from "../utils-tools";
import { compareLists } from "../utils-pro";

const casingOptions = [
  { value: "none", label: "Keep" },
  { value: "upper", label: "Upper" },
  { value: "lower", label: "Lower" },
];

export function TextToolkitTool() {
  const { t } = useI18n();
  const [input, setInput] = useToolInput("text-toolkit", "apple, banana,, cherry");
  const [source, setSource] = useState("comma");
  const [target, setTarget] = useState("newline");
  const [trim, setTrim] = useState(true);
  const [collapse, setCollapse] = useState(false);
  const [casing, setCasing] = useState("none");
  const [sort, setSort] = useState(false);
  const [unique, setUnique] = useState(false);
  const [removeEmpty, setRemoveEmpty] = useState(true);

  const value = useMemo(
    () => textToolkit(input, { source, target, trim, collapse, casing, sort, unique, removeEmpty }),
    [input, source, target, trim, collapse, casing, sort, unique, removeEmpty]
  );

  return (
    <div>
      <div className="options-panel horizontal-wrap">
        <div className="options-row">
          <div className="option-item">
            <span className="option-label">Source Delimiter</span>
            <div className="segmented">
              {["comma", "space", "newline"].map((name) => (
                <button key={`s-${name}`} type="button" className={source === name ? "selected" : ""} onClick={() => setSource(name)}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="option-item">
            <span className="option-label">Target Delimiter</span>
            <div className="segmented">
              {["comma", "space", "newline"].map((name) => (
                <button key={`t-${name}`} type="button" className={target === name ? "selected" : ""} onClick={() => setTarget(name)}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="option-item">
            <span className="option-label">Casing</span>
            <Segmented
              className="ant-control compact-segmented"
              block
              size="large"
              value={casing}
              onChange={(val) => setCasing(String(val))}
              options={casingOptions}
            />
          </div>
        </div>
        <div className="checkbox-group">
          <label className="checkbox-field"><input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} /> <span>Trim punctuation</span></label>
          <label className="checkbox-field"><input type="checkbox" checked={collapse} onChange={(e) => setCollapse(e.target.checked)} /> <span>Collapse punctuation</span></label>
          <label className="checkbox-field"><input type="checkbox" checked={sort} onChange={(e) => setSort(e.target.checked)} /> <span>Sort lines</span></label>
          <label className="checkbox-field"><input type="checkbox" checked={unique} onChange={(e) => setUnique(e.target.checked)} /> <span>Unique lines</span></label>
          <label className="checkbox-field"><input type="checkbox" checked={removeEmpty} onChange={(e) => setRemoveEmpty(e.target.checked)} /> <span>Remove empty elements</span></label>
        </div>
      </div>
      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample="apple, banana,, cherry" allowFile />
        <Output result={{ ok: true, value }} />
      </div>
    </div>
  );
}

export function StringInspectorTool() {
  const { t } = useI18n();
  const sample = "DevUtils Web\nTabs\tspaces  emoji: ⚙️";
  const [input, setInput] = useToolInput("string-inspector", sample);
  const inspected = useMemo(() => inspectString(input), [input]);

  return (
    <div className="tool-grid two">
      <TextArea label={t("common.input")} value={input} setValue={setInput} sample={sample} allowFile />
      <Output result={{ ok: true, value: inspected }} label={t("common.output")} />
    </div>
  );
}

export function CaseConverterTool() {
  const { t } = useI18n();
  const sample = "getUserProfileById\nhttp_response_status_code\nkebab-case-example";
  const [input, setInput] = useToolInput("case-converter", sample);
  const variants = useMemo(() => convertAllCases(input), [input]);

  return (
    <div className="tool-grid two">
      <TextArea label={t("common.input")} value={input} setValue={setInput} sample={sample} allowFile />
      <div className="options-panel" style={{ marginBottom: 0 }}>
        <div className="field-header">
          <span>{t("common.output")}</span>
        </div>
        <div className="case-grid">
          {Object.entries(variants).map(([label, value]) => (
            <div key={label} className="case-row">
              <div className="case-row-head">
                <span>{label}</span>
                <CopyButton value={value} />
              </div>
              <pre>{value || "—"}</pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const REGEX_CHEATSHEET: Array<[string, string]> = [
  ["\\d+", "Digits"],
  ["\\w+", "Word chars"],
  ["\\s+", "Whitespace"],
  ["[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", "Email"],
  ["https?://[^\\s]+", "URL"],
  ["\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b", "IPv4"],
  ["(?<name>\\w+)", "Named group"],
  ["(?=\\d)", "Lookahead"],
  ["^...$", "Line anchors"],
];

function highlightRegexMatches(input: string, pattern: string, flags: string): React.ReactNode {
  if (!pattern) return input;
  try {
    const cleanFlags = [...new Set(flags.replace(/[^dgimsuvy]/g, ""))].join("");
    const re = new RegExp(pattern, cleanFlags.includes("g") ? cleanFlags : `${cleanFlags}g`);
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let count = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(input)) !== null && count < 500) {
      if (m.index > lastIndex) parts.push(input.slice(lastIndex, m.index));
      parts.push(
        <mark key={`${m.index}-${count}`} className="regex-highlight">
          {m[0] || "∅"}
        </mark>
      );
      lastIndex = m.index + m[0].length;
      if (m[0] === "") {
        re.lastIndex += 1;
        if (re.lastIndex > input.length) break;
      }
      count += 1;
    }
    if (lastIndex < input.length) parts.push(input.slice(lastIndex));
    return parts.length ? parts : input;
  } catch {
    return input;
  }
}

export function RegexTool() {
  const { t } = useI18n();
  const [pattern, setPattern] = useState("\\w+");
  const [flags, setFlags] = useState("gi");
  const [replacement, setReplacement] = useState("");
  const [replaceEnabled, setReplaceEnabled] = useState(false);
  const [input, setInput] = useToolInput("regex-matching", "DevUtils Web 2026 — contact dev@example.com");

  const result = useMemo(
    () => regexInspect(pattern, flags, input, replacement, { replaceEnabled: replaceEnabled || replacement.length > 0 }),
    [pattern, flags, input, replacement, replaceEnabled]
  );

  const highlighted = useMemo(() => highlightRegexMatches(input, pattern, flags), [input, pattern, flags]);

  const output = result.ok
    ? {
        ok: true as const,
        value: `Matches: ${result.value.matchCount}\n${result.value.summary}${
          replaceEnabled || replacement.length > 0 ? `\n\nReplacement:\n${result.value.replaced}` : ""
        }`,
      }
    : result;

  return (
    <div className="stacked-tool">
      <div className="options-panel">
        <div className="options-row">
          <label className="field">
            <span>Pattern</span>
            <input value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="Pattern" />
          </label>
          <label className="field" style={{ flex: "0 1 140px" }}>
            <span>Flags</span>
            <input value={flags} onChange={(e) => setFlags(e.target.value)} placeholder="gi" />
          </label>
          <label className="field">
            <span>Replacement</span>
            <input value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder="Replacement (can be empty)" />
          </label>
          <label className="checkbox-field" style={{ alignSelf: "center", paddingTop: 18 }}>
            <input type="checkbox" checked={replaceEnabled} onChange={(e) => setReplaceEnabled(e.target.checked)} />
            <span>Enable empty replacement</span>
          </label>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          <span className="option-label" style={{ marginRight: 4 }}>Cheatsheet:</span>
          {REGEX_CHEATSHEET.map(([snippet, label]) => (
            <button
              key={label}
              type="button"
              className="secondary-action"
              style={{ minHeight: 30, padding: "4px 9px", fontSize: "0.78rem" }}
              onClick={() => setPattern(snippet)}
              title={snippet}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="tool-grid two">
        <TextArea label={t("common.input")} value={input} setValue={setInput} sample="DevUtils Web 2026 — contact dev@example.com" allowFile />
        <div className="preview-stack">
          <div className="output-block">
            <div className="output-bar">
              <span>Highlighted Matches ({result.ok ? result.value.matchCount : 0})</span>
            </div>
            <pre style={{ minHeight: 160 }}>{highlighted}</pre>
          </div>
          <Output result={output} />
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * List / Set Comparer
 * ========================================================================= */

export function ListComparerTool() {
  const { t } = useI18n();
  const [left, setLeft] = useToolInput("list-comparer", "react\nvite\ntypescript\nvitest\nantd");
  const [right, setRight] = useState("react\nvite\ntypescript\ntailwind\nplaywright");
  const [trim, setTrim] = useState(true);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [sort, setSort] = useState(true);
  const [activeSet, setActiveSet] = useState<"intersection" | "onlyLeft" | "onlyRight" | "union" | "symmetricDiff">("intersection");

  const result = useMemo(() => compareLists(left, right, { trim, ignoreCase, sort }), [left, right, trim, ignoreCase, sort]);

  const setText = result[activeSet].join("\n");

  return (
    <div className="stacked-tool">
      <div className="options-panel horizontal-wrap">
        <div className="checkbox-group" style={{ marginTop: 0 }}>
          <label className="checkbox-field">
            <input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} />
            <span>Trim lines</span>
          </label>
          <label className="checkbox-field">
            <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
            <span>Ignore case</span>
          </label>
          <label className="checkbox-field">
            <input type="checkbox" checked={sort} onChange={(e) => setSort(e.target.checked)} />
            <span>Sort output</span>
          </label>
        </div>
      </div>

      <div className="tool-grid two">
        <TextArea label={`${t("toolDetails.listCompare.listA")} (${result.leftCount})`} value={left} setValue={setLeft} allowFile />
        <TextArea label={`${t("toolDetails.listCompare.listB")} (${result.rightCount})`} value={right} setValue={setRight} allowFile />
      </div>

      <div className="segmented" style={{ flexWrap: "wrap" }}>
        {(
          [
            ["intersection", `${t("toolDetails.listCompare.intersection")} (${result.intersection.length})`],
            ["onlyLeft", `${t("toolDetails.listCompare.onlyA")} (${result.onlyLeft.length})`],
            ["onlyRight", `${t("toolDetails.listCompare.onlyB")} (${result.onlyRight.length})`],
            ["union", `${t("toolDetails.listCompare.union")} (${result.union.length})`],
            ["symmetricDiff", `${t("toolDetails.listCompare.symmetricDiff")} (${result.symmetricDiff.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={activeSet === key ? "selected" : ""}
            onClick={() => setActiveSet(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <Output result={{ ok: true, value: setText }} downloadName={`${activeSet}.txt`} />
    </div>
  );
}

function renderInlineChunks(chunks: DiffChunk[]) {
  return chunks.map((chunk, index) => {
    if (chunk.type === "delete") {
      return (
        <span key={index} className="diff-chunk-delete">
          <span className="diff-marker" aria-hidden="true">−</span>
          {chunk.value}
        </span>
      );
    }
    if (chunk.type === "insert") {
      return (
        <span key={index} className="diff-chunk-insert">
          <span className="diff-marker" aria-hidden="true">+</span>
          {chunk.value}
        </span>
      );
    }
    return (
      <span key={index} className="diff-chunk-match">
        {chunk.value}
      </span>
    );
  });
}

export function TextDiffTool() {
  const { t } = useI18n();
  const [left, setLeft] = useToolInput("text-diff", "DevUtils for macOS\nRuns locally\nFast tools");
  const [right, setRight] = useState("DevUtils for Web\nRuns locally in browser\nFast tools");
  const [viewMode, setViewMode] = useState<"inline" | "split" | "unified">("inline");
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);

  const options = useMemo(() => ({ ignoreWhitespace, ignoreCase }), [ignoreWhitespace, ignoreCase]);
  const chunks = useMemo(() => diffTextChunks(left, right, options), [left, right, options]);
  const rows = useMemo(() => diffLineRows(left, right, options), [left, right, options]);
  const unified = useMemo(() => diffUnified(left, right, options), [left, right, options]);
  const hasChanges = chunks.some((chunk) => chunk.type !== "match");

  return (
    <div className="stacked-tool">
      <div className="options-panel horizontal-wrap">
        <div className="option-item">
          <span className="option-label">View</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={viewMode}
            onChange={(val) => setViewMode(val as "inline" | "split" | "unified")}
            options={[
              { value: "inline", label: t("toolDetails.diff.viewInline") },
              { value: "split", label: t("toolDetails.diff.viewSplit") },
              { value: "unified", label: t("toolDetails.diff.viewUnified") },
            ]}
          />
        </div>
        <div className="checkbox-group" style={{ flex: "1 1 280px", alignSelf: "center" }}>
          <label className="checkbox-field">
            <input type="checkbox" checked={ignoreWhitespace} onChange={(e) => setIgnoreWhitespace(e.target.checked)} />
            <span>{t("toolDetails.diff.ignoreWhitespace")}</span>
          </label>
          <label className="checkbox-field">
            <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
            <span>{t("toolDetails.diff.ignoreCase")}</span>
          </label>
        </div>
      </div>

      <div className="tool-grid two">
        <TextArea label={t("toolDetails.diff.originalText")} value={left} setValue={setLeft} allowFile />
        <TextArea label={t("toolDetails.diff.changedText")} value={right} setValue={setRight} allowFile />
      </div>

      <div className="output-block">
        <div className="output-bar">
          <div className="diff-output-title">
            <span>{hasChanges ? t("toolDetails.diff.changed") : t("toolDetails.diff.identical")}</span>
            <span className={`diff-status ${hasChanges ? "diff-status-changed" : "diff-status-same"}`} aria-live="polite">
              {hasChanges ? t("toolDetails.diff.differencesFound") : t("toolDetails.diff.noDifferences")}
            </span>
            <span className="diff-legend" aria-label="Diff legend">
              <span className="diff-legend-item diff-legend-delete"><b>−</b> {t("toolDetails.diff.legendDelete")}</span>
              <span className="diff-legend-item diff-legend-insert"><b>+</b> {t("toolDetails.diff.legendInsert")}</span>
            </span>
          </div>
          <div className="toolbar-actions">
            <button
              type="button"
              className="icon-button"
              onClick={() => downloadFile(unified, "changes.patch", "text/x-diff;charset=utf-8")}
              title={t("toolDetails.diff.exportPatch")}
            >
              <Download size={16} />
            </button>
            <CopyButton value={unified} />
          </div>
        </div>

        {viewMode === "inline" && (
          <pre className="diff-output-pre">{renderInlineChunks(chunks)}</pre>
        )}

        {viewMode === "unified" && (
          <pre className="diff-output-pre">
            {unified.split("\n").map((line, i) => {
              const cls = line.startsWith("+") && !line.startsWith("+++")
                ? "diff-line-insert"
                : line.startsWith("-") && !line.startsWith("---")
                  ? "diff-line-delete"
                  : line.startsWith("@@")
                    ? "diff-line-hunk"
                    : "";
              return (
                <div key={i} className={cls}>
                  {line || " "}
                </div>
              );
            })}
          </pre>
        )}

        {viewMode === "split" && (
          <div className="diff-split-table">
            {rows.map((row, idx) => (
              <div key={idx} className={`diff-split-row diff-split-${row.type}`}>
                <div className="diff-split-cell diff-split-left">
                  <span className="diff-line-num">{row.leftLine ?? ""}</span>
                  <span className="diff-line-code">
                    {row.leftChunks ? renderInlineChunks(row.leftChunks) : row.leftText}
                  </span>
                </div>
                <div className="diff-split-cell diff-split-right">
                  <span className="diff-line-num">{row.rightLine ?? ""}</span>
                  <span className="diff-line-code">
                    {row.rightChunks ? renderInlineChunks(row.rightChunks) : row.rightText}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
