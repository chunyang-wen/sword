import React, { useEffect, useMemo, useState } from "react";
import { AutoComplete, Input, Segmented, Select } from "antd";
import { ChevronDown, ExternalLink } from "lucide-react";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { CopyButton, DualTransform, Output } from "../components/ToolChrome";
import { fetchLocalCheatsheet, parseCheatsheetMarkdown, type ParsedCheatsheet } from "../utils";
import {
  chmodToOctal,
  chmodToSymbolic,
  parseChmodOctal,
  parseChmodSymbolic,
  shellQuote,
  type ChmodState,
} from "../utils-extra";
import { composeToDockerRun, dockerRunToCompose } from "../utils-tools";

/* =========================================================================
 * 1. CLI Cheatsheet (Click-to-copy per snippet + description search)
 * ========================================================================= */

interface CheatsheetIndex {
  linux: string[];
  macos: string[];
  descriptions?: Record<string, string>;
}

function renderTldrCommand(cmd: string) {
  const parts = cmd.split(/(\{\{[^}]+\}\})/g);
  return parts.map((part, idx) =>
    part.startsWith("{{") && part.endsWith("}}") ? (
      <span key={idx} className="tldr-arg">
        {part.slice(2, -2)}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function CliCheatsheetTool() {
  const { t } = useI18n();
  const [platform, setPlatform] = useState<string>("linux");
  const [command, setCommand] = useToolInput("cli-cheatsheet", "tar");
  const [inputValue, setInputValue] = useState<string>(command);
  const [parsedSheet, setParsedSheet] = useState<ParsedCheatsheet | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [indexData, setIndexData] = useState<CheatsheetIndex>({ linux: [], macos: [], descriptions: {} });

  useEffect(() => {
    fetch("./cheatsheets/index.json")
      .then((res) => res.json())
      .then((data) => setIndexData(data))
      .catch(() => {});
  }, []);

  const commandOptions = useMemo(() => {
    const list = (platform === "macos" ? indexData.macos : indexData.linux) || [];
    const descs = indexData.descriptions || {};
    const q = inputValue.trim().toLowerCase();
    const filtered = q
      ? list.filter((cmd) => cmd.toLowerCase().includes(q) || (descs[cmd] || "").toLowerCase().includes(q))
      : list;
    return filtered.slice(0, 80).map((cmd) => ({
      value: cmd,
      label: (
        <div className="cheatsheet-option-row">
          <strong>{cmd}</strong>
          {descs[cmd] && <span>{descs[cmd]}</span>}
        </div>
      ),
    }));
  }, [indexData, platform, inputValue]);

  useEffect(() => {
    let canceled = false;
    const fetchIt = async () => {
      if (!command.trim()) {
        setParsedSheet(null);
        setErrorMsg("");
        return;
      }
      setLoading(true);
      setErrorMsg("");
      const res = await fetchLocalCheatsheet(platform, command);
      if (canceled) return;
      if (res.ok) {
        setParsedSheet(parseCheatsheetMarkdown(res.value.content));
      } else {
        setErrorMsg(res.error);
        setParsedSheet(null);
      }
      setLoading(false);
    };
    const timer = window.setTimeout(fetchIt, 200);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [platform, command]);

  useEffect(() => {
    setInputValue(command);
  }, [command]);

  return (
    <div className="stacked-tool cli-cheatsheet">
      <div className="controls-panel horizontal">
        <label className="field segmented-field">
          <span>{t("toolDetails.cheatsheet.platform")}</span>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={platform}
            onChange={(value) => setPlatform(String(value))}
            options={[
              { label: "Linux", value: "linux" },
              { label: "macOS", value: "macos" },
            ]}
          />
        </label>
        <label className="field wide-field">
          <span>{t("toolDetails.cheatsheet.command")}</span>
          <AutoComplete
            size="large"
            value={inputValue}
            onChange={(val) => setInputValue(val)}
            onSelect={(val) => {
              const normalized = val.trim().toLowerCase();
              setCommand(normalized);
              setInputValue(normalized);
            }}
            onBlur={() => setInputValue(command)}
            options={commandOptions}
            filterOption={false}
            style={{ width: "100%" }}
          >
            <Input
              className="ant-control"
              placeholder={t("toolDetails.cheatsheet.commandPlaceholder")}
              suffix={<ChevronDown size={16} color="var(--muted)" />}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setInputValue(command);
                  e.currentTarget.blur();
                } else if (e.key === "Enter") {
                  setCommand(inputValue.trim().toLowerCase());
                }
              }}
            />
          </AutoComplete>
        </label>
      </div>

      <div className="cheatsheet-content output-block" style={{ padding: "20px" }}>
        {loading ? (
          <div className="notice">{t("common.loading")}</div>
        ) : errorMsg ? (
          <div className="error">{errorMsg}</div>
        ) : parsedSheet ? (
          <div className="markdown-body">
            <div className="cheatsheet-header-row">
              <h1>{parsedSheet.title || command}</h1>
              {parsedSheet.moreInfo && (
                <a href={parsedSheet.moreInfo} target="_blank" rel="noreferrer" className="secondary-action">
                  <ExternalLink size={14} /> {t("toolDetails.cheatsheet.moreInfo")}
                </a>
              )}
            </div>
            {parsedSheet.description.length > 0 && (
              <div className="tldr-blockquote">
                {parsedSheet.description.map((desc, idx) => (
                  <p key={idx}>{desc}</p>
                ))}
              </div>
            )}
            <div className="cheatsheet-examples">
              {parsedSheet.examples.map((ex, idx) => (
                <div key={idx} className="cheatsheet-example-card">
                  <div className="cheatsheet-example-desc">{ex.description}</div>
                  <div className="cheatsheet-example-cmd-row">
                    <code>{renderTldrCommand(ex.command)}</code>
                    <CopyButton value={ex.command} title={t("toolDetails.cheatsheet.copyCommand")} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="notice">{t("toolDetails.cheatsheet.typeCommandPrompt")}</div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * 2. Generic CLI Command Builder (git, rg, fd, find, grep, xargs, kubectl)
 * ========================================================================= */

type CliCommandId = "git" | "rg" | "fd" | "find" | "grep" | "xargs" | "kubectl";
type CliOptionKind = "text" | "number" | "boolean" | "select";

interface CliOption {
  key: string;
  label: string;
  flag?: string;
  kind: CliOptionKind;
  placeholder?: string;
  defaultValue?: string | boolean;
  choices?: Array<{ value: string; label: string }>;
  help: string;
  visibleIf?: { key: string; values: (string | boolean)[] };
  osCompat?: ("linux" | "macos")[];
}

interface CliCommandDef {
  id: CliCommandId;
  label: string;
  summary: string;
  docs: string;
  repo?: string;
  options: CliOption[];
}

const cliCommandDefs: CliCommandDef[] = [
  {
    id: "git",
    label: "git",
    summary: "Version control workflows: status, log, diff, grep, branches, commits, remotes.",
    docs: "https://git-scm.com/docs",
    repo: "https://github.com/git/git",
    options: [
      {
        key: "subcommand",
        label: "Subcommand",
        kind: "select",
        defaultValue: "log",
        help: "Choose the Git operation to build.",
        choices: ["status", "log", "diff", "grep", "add", "commit", "branch", "switch", "checkout", "clone", "pull", "push"].map(
          (value) => ({ value, label: value })
        ),
      },
      { key: "target", label: "Path / ref / repo", kind: "text", placeholder: "e.g. src or main", help: "Main positional argument." },
      { key: "message", label: "Commit message", kind: "text", placeholder: "e.g. Fix cron hour input", help: "Used by git commit -m.", visibleIf: { key: "subcommand", values: ["commit"] } },
      { key: "pattern", label: "Grep pattern", kind: "text", placeholder: "e.g. TODO|FIXME", help: "Used by git grep.", visibleIf: { key: "subcommand", values: ["grep"] } },
      { key: "all", label: "--all / -a", kind: "boolean", help: "Show all branches for log/branch, or stage tracked changes for commit.", visibleIf: { key: "subcommand", values: ["log", "branch", "commit"] } },
      { key: "patch", label: "--patch", kind: "boolean", flag: "--patch", help: "Interactively choose hunks.", visibleIf: { key: "subcommand", values: ["add", "commit", "checkout"] } },
      { key: "oneline", label: "--oneline", kind: "boolean", flag: "--oneline", defaultValue: true, help: "Compact one-commit-per-line log output.", visibleIf: { key: "subcommand", values: ["log"] } },
      { key: "stat", label: "--stat", kind: "boolean", flag: "--stat", help: "Show changed file summary.", visibleIf: { key: "subcommand", values: ["log", "diff"] } },
      { key: "create", label: "-b / -c create", kind: "boolean", help: "Create a new branch when switching/checking out.", visibleIf: { key: "subcommand", values: ["switch", "checkout"] } },
      { key: "verbose", label: "--verbose", kind: "boolean", flag: "--verbose", help: "Show more details.", visibleIf: { key: "subcommand", values: ["branch", "commit", "checkout"] } },
    ],
  },
  {
    id: "rg",
    label: "rg",
    summary: "Fast recursive text search with ripgrep.",
    docs: "https://github.com/BurntSushi/ripgrep/blob/master/GUIDE.md",
    repo: "https://github.com/BurntSushi/ripgrep",
    options: [
      { key: "pattern", label: "Pattern", kind: "text", defaultValue: "TODO", help: "Regex or fixed string to search for." },
      { key: "path", label: "Path", kind: "text", defaultValue: ".", help: "File or directory to search." },
      { key: "type", label: "--type", kind: "text", placeholder: "e.g. ts, py, rust", help: "Search only files matching a ripgrep type." },
      { key: "glob", label: "--glob", kind: "text", placeholder: "e.g. *.tsx or !dist/**", help: "Include or exclude paths with glob syntax." },
      { key: "context", label: "--context", kind: "number", placeholder: "2", help: "Show N lines before and after each match." },
      { key: "ignoreCase", label: "--ignore-case", kind: "boolean", flag: "--ignore-case", help: "Case-insensitive search." },
      { key: "fixed", label: "--fixed-strings", kind: "boolean", flag: "--fixed-strings", help: "Treat pattern literally." },
      { key: "filesWithMatches", label: "--files-with-matches", kind: "boolean", flag: "--files-with-matches", help: "Print only matching file names." },
      { key: "lineNumber", label: "--line-number", kind: "boolean", flag: "--line-number", defaultValue: true, help: "Show line numbers." },
      { key: "hidden", label: "--hidden", kind: "boolean", flag: "--hidden", help: "Search hidden files and directories." },
      { key: "noIgnore", label: "--no-ignore", kind: "boolean", flag: "--no-ignore", help: "Do not respect .gitignore files." },
      { key: "json", label: "--json", kind: "boolean", flag: "--json", help: "Emit structured JSON output." },
    ],
  },
  {
    id: "fd",
    label: "fd",
    summary: "Friendly, fast file finding by name, path, type, extension, and command execution.",
    docs: "https://github.com/sharkdp/fd#how-to-use",
    repo: "https://github.com/sharkdp/fd",
    options: [
      { key: "pattern", label: "Pattern", kind: "text", placeholder: "e.g. README", help: "Regex or substring used to match file names." },
      { key: "path", label: "Path", kind: "text", defaultValue: ".", help: "Directory to search from." },
      {
        key: "type",
        label: "--type",
        kind: "select",
        defaultValue: "",
        help: "Restrict matches by file type.",
        choices: [
          { value: "", label: "Any" },
          { value: "f", label: "File" },
          { value: "d", label: "Directory" },
          { value: "l", label: "Symlink" },
          { value: "x", label: "Executable" },
          { value: "e", label: "Empty" },
        ],
      },
      { key: "extension", label: "--extension", kind: "text", placeholder: "e.g. md", help: "Filter by extension without dot." },
      { key: "exclude", label: "--exclude", kind: "text", placeholder: "e.g. node_modules", help: "Exclude file/directory pattern." },
      { key: "maxDepth", label: "--max-depth", kind: "number", placeholder: "3", help: "Limit recursive search depth." },
      { key: "exec", label: "--exec", kind: "text", placeholder: "e.g. wc -l {}", help: "Run a command for each result." },
      { key: "hidden", label: "--hidden", kind: "boolean", flag: "--hidden", help: "Include hidden files." },
      { key: "noIgnore", label: "--no-ignore", kind: "boolean", flag: "--no-ignore", help: "Ignore .gitignore files." },
      { key: "caseSensitive", label: "--case-sensitive", kind: "boolean", flag: "--case-sensitive", help: "Case-sensitive matching." },
      { key: "stripCwd", label: "--strip-cwd-prefix", kind: "boolean", flag: "--strip-cwd-prefix", defaultValue: true, help: "Strip leading ./ prefix." },
    ],
  },
  {
    id: "find",
    label: "find",
    summary: "Portable POSIX file search by name, type, time, size, and exec actions.",
    docs: "https://man7.org/linux/man-pages/man1/find.1.html",
    repo: "https://git.savannah.gnu.org/cgit/findutils.git",
    options: [
      { key: "path", label: "Path", kind: "text", defaultValue: ".", help: "Directory to search from." },
      { key: "name", label: "-name", kind: "text", placeholder: "e.g. *.log", help: "Shell pattern for file names." },
      {
        key: "type",
        label: "-type",
        kind: "select",
        defaultValue: "",
        help: "Restrict results by file type.",
        choices: [
          { value: "", label: "Any" },
          { value: "f", label: "File" },
          { value: "d", label: "Directory" },
          { value: "l", label: "Symlink" },
        ],
      },
      { key: "maxDepth", label: "-maxdepth", kind: "number", placeholder: "2", help: "Limit recursion depth." },
      { key: "mtime", label: "-mtime", kind: "text", placeholder: "e.g. -7", help: "Modification time in days." },
      { key: "size", label: "-size", kind: "text", placeholder: "e.g. +10M", help: "Filter by file size." },
      { key: "exec", label: "-exec", kind: "text", placeholder: "e.g. rm {} \\;", help: "Execute command on each match." },
      { key: "print0", label: "-print0", kind: "boolean", help: "NUL-separated output for xargs -0." },
    ],
  },
  {
    id: "grep",
    label: "grep",
    summary: "Classic text search for portable scripts and pipelines.",
    docs: "https://www.gnu.org/software/grep/manual/grep.html",
    repo: "https://git.savannah.gnu.org/cgit/grep.git",
    options: [
      { key: "pattern", label: "Pattern", kind: "text", defaultValue: "TODO", help: "Pattern to search for." },
      { key: "path", label: "Path", kind: "text", defaultValue: ".", help: "File or directory to search." },
      { key: "recursive", label: "--recursive", kind: "boolean", flag: "--recursive", defaultValue: true, help: "Recurse into directories." },
      { key: "ignoreCase", label: "--ignore-case", kind: "boolean", flag: "--ignore-case", help: "Case-insensitive search." },
      { key: "extended", label: "--extended-regexp", kind: "boolean", flag: "--extended-regexp", help: "Use extended regex." },
      { key: "fixed", label: "--fixed-strings", kind: "boolean", flag: "--fixed-strings", help: "Literal string match." },
      { key: "lineNumber", label: "--line-number", kind: "boolean", flag: "--line-number", defaultValue: true, help: "Show line numbers." },
      { key: "filesWithMatches", label: "--files-with-matches", kind: "boolean", flag: "--files-with-matches", help: "Print only matching file names." },
      { key: "invert", label: "--invert-match", kind: "boolean", flag: "--invert-match", help: "Select non-matching lines." },
      { key: "context", label: "--context", kind: "number", placeholder: "2", help: "Lines of surrounding context." },
    ],
  },
  {
    id: "xargs",
    label: "xargs",
    summary: "Turn stdin items into command arguments for batch processing.",
    docs: "https://www.gnu.org/software/findutils/manual/html_node/find_html/xargs-options.html",
    repo: "https://git.savannah.gnu.org/cgit/findutils.git",
    options: [
      { key: "command", label: "Command", kind: "text", defaultValue: "echo", help: "Command to run with arguments from stdin." },
      { key: "maxArgs", label: "-n / --max-args", kind: "number", defaultValue: "1", help: "At most N items per invocation." },
      { key: "replace", label: "-I", kind: "text", defaultValue: "{}", help: "Replacement placeholder token." },
      { key: "parallel", label: "-P / --max-procs", kind: "number", defaultValue: "4", help: "Run up to N processes in parallel." },
      { key: "null", label: "-0 (NUL delimited)", kind: "boolean", flag: "-0", defaultValue: true, help: "Read NUL-separated input." },
      { key: "verbose", label: "-t (verbose)", kind: "boolean", flag: "-t", help: "Print each command before running." },
      { key: "noRunIfEmpty", label: "--no-run-if-empty", kind: "boolean", flag: "--no-run-if-empty", defaultValue: true, help: "GNU xargs only: skip if stdin is empty.", osCompat: ["linux"] },
    ],
  },
  {
    id: "kubectl",
    label: "kubectl",
    summary: "Kubernetes cluster manager and command-line tool.",
    docs: "https://kubernetes.io/docs/reference/kubectl/",
    repo: "https://github.com/kubernetes/kubectl",
    options: [
      {
        key: "subcommand",
        label: "Subcommand",
        kind: "select",
        defaultValue: "get",
        help: "The Kubernetes action to perform.",
        choices: ["get", "describe", "create", "apply", "delete", "logs", "exec", "port-forward", "edit"].map((v) => ({
          value: v,
          label: v,
        })),
      },
      {
        key: "resource",
        label: "Resource type",
        kind: "select",
        defaultValue: "pods",
        help: "Kubernetes resource type.",
        choices: ["", "pods", "deployments", "services", "ingress", "nodes", "namespaces", "configmaps", "secrets", "all"].map(
          (v) => ({ value: v, label: v || "None" })
        ),
        visibleIf: { key: "subcommand", values: ["get", "describe", "delete", "edit", "port-forward"] },
      },
      { key: "name", label: "Resource name", kind: "text", placeholder: "e.g. my-pod", help: "Specific resource name.", visibleIf: { key: "subcommand", values: ["get", "describe", "delete", "logs", "exec", "port-forward", "edit"] } },
      { key: "namespace", label: "Namespace (-n)", kind: "text", placeholder: "e.g. kube-system", help: "Target namespace." },
      { key: "allNamespaces", label: "All namespaces (-A)", kind: "boolean", flag: "-A", help: "List across all namespaces.", visibleIf: { key: "subcommand", values: ["get", "describe"] } },
      { key: "file", label: "File (-f)", kind: "text", placeholder: "e.g. deployment.yaml", help: "Manifest file or directory.", visibleIf: { key: "subcommand", values: ["apply", "create", "delete"] } },
      {
        key: "output",
        label: "Output format (-o)",
        kind: "select",
        defaultValue: "",
        help: "Output format.",
        choices: [
          { value: "", label: "Default" },
          { value: "wide", label: "wide" },
          { value: "yaml", label: "yaml" },
          { value: "json", label: "json" },
        ],
        visibleIf: { key: "subcommand", values: ["get", "describe"] },
      },
      { key: "container", label: "Container (-c)", kind: "text", placeholder: "e.g. app", help: "Container name inside pod.", visibleIf: { key: "subcommand", values: ["logs", "exec"] } },
      { key: "follow", label: "Follow logs (-f)", kind: "boolean", flag: "-f", help: "Stream logs live.", visibleIf: { key: "subcommand", values: ["logs"] } },
      { key: "it", label: "Interactive (-it)", kind: "boolean", flag: "-it", help: "Attach interactive TTY.", visibleIf: { key: "subcommand", values: ["exec"] } },
      { key: "command", label: "Command / Ports", kind: "text", placeholder: "e.g. sh or 8080:80", help: "Command for exec or ports for port-forward.", visibleIf: { key: "subcommand", values: ["exec", "port-forward"] } },
    ],
  },
];

function isOptionActive(option: CliOption | undefined, values: Record<string, string | boolean>, osMode: "linux" | "macos") {
  if (!option) return false;
  if (option.osCompat && !option.osCompat.includes(osMode)) return false;
  if (option.visibleIf && !option.visibleIf.values.includes(values[option.visibleIf.key])) return false;
  return true;
}

function cliDefaults(def: CliCommandDef) {
  return Object.fromEntries(
    def.options.map((opt) => [opt.key, opt.defaultValue ?? (opt.kind === "boolean" ? false : "")])
  ) as Record<string, string | boolean>;
}

function buildGenericCliCommand(def: CliCommandDef, values: Record<string, string | boolean>, osMode: "linux" | "macos") {
  const val = (key: string) => {
    const opt = def.options.find((o) => o.key === key);
    return isOptionActive(opt, values, osMode) ? String(values[key] ?? "").trim() : "";
  };
  const boolVal = (key: string) => {
    const opt = def.options.find((o) => o.key === key);
    return isOptionActive(opt, values, osMode) ? Boolean(values[key]) : false;
  };
  const pushFlags = (args: string[]) => {
    def.options.forEach((opt) => {
      if (isOptionActive(opt, values, osMode) && opt.kind === "boolean" && opt.flag && Boolean(values[opt.key])) {
        args.push(opt.flag);
      }
    });
  };

  switch (def.id) {
    case "git": {
      const sub = val("subcommand") || "status";
      const args = ["git", sub];
      if (sub === "commit") {
        if (boolVal("all")) args.push("-a");
        if (boolVal("patch")) args.push("--patch");
        if (boolVal("verbose")) args.push("--verbose");
        if (val("message")) args.push("-m", shellQuote(val("message")));
      } else if (sub === "log") {
        if (boolVal("oneline")) args.push("--oneline");
        if (boolVal("stat")) args.push("--stat");
        if (boolVal("all")) args.push("--all");
        if (val("target")) args.push("--", shellQuote(val("target")));
      } else if (sub === "grep") {
        if (val("pattern")) args.push(shellQuote(val("pattern")));
        if (val("target")) args.push("--", shellQuote(val("target")));
      } else if (sub === "switch") {
        if (boolVal("create")) args.push("-c");
        if (val("target")) args.push(shellQuote(val("target")));
      } else if (sub === "checkout") {
        if (boolVal("create")) args.push("-b");
        if (boolVal("patch")) args.push("--patch");
        if (val("target")) args.push(shellQuote(val("target")));
      } else if (sub === "branch") {
        if (boolVal("all")) args.push("--all");
        if (boolVal("verbose")) args.push("--verbose");
        if (val("target")) args.push(shellQuote(val("target")));
      } else {
        if (boolVal("patch") && sub === "add") args.push("--patch");
        if (boolVal("stat") && sub === "diff") args.push("--stat");
        if (val("target")) args.push(shellQuote(val("target")));
      }
      return args.filter(Boolean).join(" ");
    }
    case "rg": {
      const args = ["rg"];
      pushFlags(args);
      if (val("type")) args.push("--type", shellQuote(val("type")));
      if (val("glob")) args.push("--glob", shellQuote(val("glob")));
      if (val("context")) args.push("--context", val("context"));
      args.push(shellQuote(val("pattern") || "PATTERN"));
      if (val("path")) args.push(shellQuote(val("path")));
      return args.filter(Boolean).join(" ");
    }
    case "fd": {
      const args = ["fd"];
      pushFlags(args);
      if (val("type")) args.push("--type", val("type"));
      if (val("extension")) args.push("--extension", shellQuote(val("extension")));
      if (val("exclude")) args.push("--exclude", shellQuote(val("exclude")));
      if (val("maxDepth")) args.push("--max-depth", val("maxDepth"));
      if (val("exec")) args.push("--exec", val("exec"));
      args.push(shellQuote(val("pattern") || "."));
      if (val("path")) args.push(shellQuote(val("path")));
      return args.filter(Boolean).join(" ");
    }
    case "find": {
      const args = ["find", shellQuote(val("path") || ".")];
      if (val("maxDepth")) args.push("-maxdepth", val("maxDepth"));
      if (val("type")) args.push("-type", val("type"));
      if (val("name")) args.push("-name", shellQuote(val("name")));
      if (val("mtime")) args.push("-mtime", val("mtime"));
      if (val("size")) args.push("-size", val("size"));
      if (val("exec")) args.push("-exec", val("exec"));
      if (boolVal("print0")) args.push("-print0");
      return args.filter(Boolean).join(" ");
    }
    case "grep": {
      const args = ["grep"];
      pushFlags(args);
      if (val("context")) args.push("--context", val("context"));
      args.push(shellQuote(val("pattern") || "PATTERN"));
      if (val("path")) args.push(shellQuote(val("path")));
      return args.filter(Boolean).join(" ");
    }
    case "xargs": {
      const args = ["xargs"];
      pushFlags(args);
      if (val("maxArgs")) args.push("-n", val("maxArgs"));
      if (val("parallel")) args.push("-P", val("parallel"));
      if (val("replace")) args.push("-I", shellQuote(val("replace")));
      if (val("command")) args.push(val("command"));
      return args.filter(Boolean).join(" ");
    }
    case "kubectl": {
      const sub = val("subcommand") || "get";
      const args = ["kubectl", sub];
      const isFileCmd = sub === "apply" || sub === "create";
      if (val("namespace")) args.push("-n", shellQuote(val("namespace")));
      if (boolVal("allNamespaces") && !isFileCmd) args.push("-A");
      if (isFileCmd) {
        if (val("file")) args.push("-f", shellQuote(val("file")));
      } else {
        if (sub === "exec" && boolVal("it")) args.push("-it");
        if (sub === "logs" && boolVal("follow")) args.push("-f");
        if (val("file") && sub === "delete") args.push("-f", shellQuote(val("file")));
        if (val("resource") && !["logs", "exec", "port-forward"].includes(sub)) args.push(val("resource"));
        if (val("name")) {
          if (sub === "port-forward" && val("resource") && val("resource") !== "pods") {
            args.push(`${val("resource")}/${val("name")}`);
          } else {
            args.push(shellQuote(val("name")));
          }
        }
        if (val("container")) args.push("-c", shellQuote(val("container")));
        if (val("output") && (sub === "get" || sub === "describe")) args.push("-o", val("output"));
        if (val("command") && (sub === "exec" || sub === "port-forward")) {
          if (sub === "exec") args.push("--");
          args.push(val("command"));
        }
      }
      return args.filter(Boolean).join(" ");
    }
  }
}

export function CliCommandBuilderTool() {
  const { t } = useI18n();
  const [commandId, setCommandId] = useState<CliCommandId>("git");
  const [osMode, setOsMode] = useState<"linux" | "macos">("macos");
  const def = useMemo(() => cliCommandDefs.find((c) => c.id === commandId) ?? cliCommandDefs[0], [commandId]);
  const [valuesByCmd, setValuesByCmd] = useState<Record<string, Record<string, string | boolean>>>(() =>
    Object.fromEntries(cliCommandDefs.map((d) => [d.id, cliDefaults(d)]))
  );

  const values = valuesByCmd[def.id] ?? cliDefaults(def);
  const activeOptions = useMemo(() => def.options.filter((o) => isOptionActive(o, values, osMode)), [def, values, osMode]);
  const builtCommand = useMemo(() => buildGenericCliCommand(def, values, osMode), [def, values, osMode]);

  const setOptionValue = (key: string, nextVal: string | boolean) => {
    setValuesByCmd((prev) => ({
      ...prev,
      [def.id]: { ...(prev[def.id] ?? cliDefaults(def)), [key]: nextVal },
    }));
  };

  return (
    <div className="stacked-tool cli-builder">
      <div className="controls-panel cli-command-picker">
        <div style={{ display: "grid", gap: 12 }}>
          <label className="field">
            <span>{t("toolDetails.cliBuilder.tool")}</span>
            <Select
              className="ant-control"
              size="large"
              value={commandId}
              onChange={(val) => setCommandId(val as CliCommandId)}
              options={cliCommandDefs.map((c) => ({ value: c.id, label: c.label }))}
            />
          </label>
          <label className="field">
            <span>{t("toolDetails.cliBuilder.targetOs")}</span>
            <Segmented
              className="ant-control"
              block
              value={osMode}
              onChange={(val) => setOsMode(val as "linux" | "macos")}
              options={[
                { value: "macos", label: "macOS" },
                { value: "linux", label: "Linux" },
              ]}
            />
          </label>
        </div>

        <div className="cli-doc-card">
          <strong>{def.label}</strong>
          <span>{def.summary}</span>
          <div>
            <a href={def.docs} target="_blank" rel="noreferrer">{t("toolDetails.cliBuilder.docs")}</a>
            {def.repo && <a href={def.repo} target="_blank" rel="noreferrer">{t("toolDetails.cliBuilder.repo")}</a>}
          </div>
        </div>
      </div>

      <div className="tool-grid two">
        <div className="options-block">
          <div className="field-header">
            <span>{t("common.options")}</span>
          </div>
          <div className="options-container cli-options-container">
            {activeOptions.map((option) => {
              const v = values[option.key];
              if (option.kind === "boolean") {
                return (
                  <label key={option.key} className="checkbox-field cli-checkbox">
                    <input
                      type="checkbox"
                      checked={Boolean(v)}
                      onChange={(e) => setOptionValue(option.key, e.target.checked)}
                    />
                    <span>{option.label}</span>
                  </label>
                );
              }
              if (option.kind === "select") {
                return (
                  <label key={option.key} className="field">
                    <span>{option.label}</span>
                    <Select
                      className="ant-control"
                      size="large"
                      value={String(v ?? "")}
                      onChange={(next) => setOptionValue(option.key, String(next))}
                      options={option.choices ?? []}
                    />
                  </label>
                );
              }
              return (
                <label key={option.key} className="field">
                  <span>{option.label}</span>
                  <input
                    type={option.kind === "number" ? "number" : "text"}
                    value={String(v ?? "")}
                    placeholder={option.placeholder}
                    onChange={(e) => setOptionValue(option.key, e.target.value)}
                  />
                </label>
              );
            })}
          </div>
        </div>

        <div className="preview-stack">
          <Output label={t("toolDetails.cliBuilder.generatedCommand")} result={{ ok: true, value: builtCommand }} />
          <div className="cli-reference">
            <div className="field-header">
              <span>{t("toolDetails.cliBuilder.flagReference")}</span>
            </div>
            {activeOptions.map((opt) => (
              <div key={opt.key}>
                <strong>{opt.label}</strong>
                <span>{opt.help}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * 3. Unix Chmod Permissions Calculator
 * ========================================================================= */

const DEFAULT_CHMOD: ChmodState = {
  special: { setuid: false, setgid: false, sticky: false },
  owner: { r: true, w: true, x: true },
  group: { r: true, w: false, x: true },
  public: { r: true, w: false, x: true },
};

export function ChmodCalculatorTool() {
  const { t } = useI18n();
  const [initialTransfer] = useToolInput("chmod-calculator", "");
  const [state, setState] = useState<ChmodState>(() => {
    if (initialTransfer.trim()) {
      const oct = parseChmodOctal(initialTransfer);
      if (oct.ok) return oct.value;
      const sym = parseChmodSymbolic(initialTransfer);
      if (sym.ok) return sym.value;
    }
    return DEFAULT_CHMOD;
  });
  const [octalDraft, setOctalDraft] = useState(() => chmodToOctal(state));
  const [symbolicDraft, setSymbolicDraft] = useState(() => chmodToSymbolic(state));
  const [targetPath, setTargetPath] = useState("script.sh");
  const [error, setError] = useState<string | null>(null);

  const syncFromState = (next: ChmodState) => {
    setState(next);
    setOctalDraft(chmodToOctal(next));
    setSymbolicDraft(chmodToSymbolic(next));
    setError(null);
  };

  const handleOctalChange = (val: string) => {
    setOctalDraft(val);
    const parsed = parseChmodOctal(val);
    if (parsed.ok) {
      setState(parsed.value);
      setSymbolicDraft(chmodToSymbolic(parsed.value));
      setError(null);
    } else {
      setError(parsed.error);
    }
  };

  const handleSymbolicChange = (val: string) => {
    setSymbolicDraft(val);
    const parsed = parseChmodSymbolic(val);
    if (parsed.ok) {
      setState(parsed.value);
      setOctalDraft(chmodToOctal(parsed.value));
      setError(null);
    } else {
      setError(parsed.error);
    }
  };

  const octal = chmodToOctal(state);
  const symbolic = chmodToSymbolic(state);
  const chmodCommand = `chmod ${octal} ${targetPath.trim() || "file"}`;
  const presets = [
    { label: "600 (Private key)", mode: "600" },
    { label: "644 (Standard file)", mode: "644" },
    { label: "700 (Private dir)", mode: "700" },
    { label: "755 (Executable / Dir)", mode: "755" },
    { label: "775 (Shared group)", mode: "775" },
    { label: "1777 (Sticky /tmp)", mode: "1777" },
  ];

  return (
    <div className="stacked-tool">
      <div className="controls-panel">
        <div className="options-row">
          <label className="field">
            <span>{t("toolDetails.chmod.octal")}</span>
            <input value={octalDraft} onChange={(e) => handleOctalChange(e.target.value)} placeholder="755" />
          </label>
          <label className="field">
            <span>{t("toolDetails.chmod.symbolic")}</span>
            <input value={symbolicDraft} onChange={(e) => handleSymbolicChange(e.target.value)} placeholder="rwxr-xr-x" />
          </label>
          <label className="field">
            <span>{t("toolDetails.chmod.targetPath")}</span>
            <input value={targetPath} onChange={(e) => setTargetPath(e.target.value)} placeholder="script.sh" />
          </label>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {presets.map((p) => (
            <button
              key={p.mode}
              type="button"
              className="secondary-action"
              onClick={() => {
                const parsed = parseChmodOctal(p.mode);
                if (parsed.ok) syncFromState(parsed.value);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        {error && <div className="error compact-error">{error}</div>}
      </div>

      <div className="tool-grid two">
        <div className="options-block">
          <div className="field-header">
            <span>Permissions Matrix</span>
          </div>
          <div className="options-container">
            <div className="chmod-grid">
              {(["owner", "group", "public"] as const).map((role) => (
                <div key={role} className="chmod-column">
                  <strong>
                    {role === "owner"
                      ? t("toolDetails.chmod.owner")
                      : role === "group"
                        ? t("toolDetails.chmod.group")
                        : t("toolDetails.chmod.publicLabel")}
                  </strong>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={state[role].r}
                      onChange={(e) => syncFromState({ ...state, [role]: { ...state[role], r: e.target.checked } })}
                    />
                    <span>{t("toolDetails.chmod.read")}</span>
                  </label>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={state[role].w}
                      onChange={(e) => syncFromState({ ...state, [role]: { ...state[role], w: e.target.checked } })}
                    />
                    <span>{t("toolDetails.chmod.write")}</span>
                  </label>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={state[role].x}
                      onChange={(e) => syncFromState({ ...state, [role]: { ...state[role], x: e.target.checked } })}
                    />
                    <span>{t("toolDetails.chmod.execute")}</span>
                  </label>
                </div>
              ))}
            </div>

            <div className="field" style={{ marginTop: 8 }}>
              <span>{t("toolDetails.chmod.special")}</span>
              <div className="checkbox-group">
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={state.special.setuid}
                    onChange={(e) => syncFromState({ ...state, special: { ...state.special, setuid: e.target.checked } })}
                  />
                  <span>SetUID (4)</span>
                </label>
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={state.special.setgid}
                    onChange={(e) => syncFromState({ ...state, special: { ...state.special, setgid: e.target.checked } })}
                  />
                  <span>SetGID (2)</span>
                </label>
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={state.special.sticky}
                    onChange={(e) => syncFromState({ ...state, special: { ...state.special, sticky: e.target.checked } })}
                  />
                  <span>Sticky Bit (1)</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <Output
          label={t("toolDetails.chmod.command")}
          result={{
            ok: true,
            value: `${chmodCommand}\n\nOctal:    ${octal}\nSymbolic: -${symbolic}\nListing:  -${symbolic}  1 user staff  0 Jan 01 00:00 ${targetPath.trim() || "file"}`,
          }}
        />
      </div>
    </div>
  );
}

/* =========================================================================
 * 4. Docker run <-> compose.yaml Converter
 * ========================================================================= */

const DOCKER_RUN_SAMPLE = `docker run -d \\
  --name web-app \\
  -p 8080:80 \\
  -e NODE_ENV=production \\
  -v ./html:/usr/share/nginx/html:ro \\
  --restart unless-stopped \\
  nginx:alpine`;

export function DockerComposeTool() {
  return (
    <DualTransform
      toolId="docker-compose-converter"
      titleA="docker run"
      titleB="compose.yaml"
      sample={DOCKER_RUN_SAMPLE}
      toB={dockerRunToCompose}
      toA={composeToDockerRun}
    />
  );
}
