import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { ConfigProvider, Select, theme as antdTheme } from "antd";
import {
  Check,
  ClipboardPaste,
  Clock,
  Github,
  Globe,
  Moon,
  Search,
  Sparkles,
  Star,
  Sun,
  Twitter,
} from "lucide-react";
import "antd/dist/reset.css";
import "./styles.css";
import { categories, toolById, tools, type ToolCategoryId, type ToolDefinition } from "./tools";
import { I18nProvider, SUPPORTED_LOCALES, useI18n, type Locale } from "./i18n";
import { ToolTransferProvider, useToolTransfer } from "./context/ToolTransferContext";
import { CommandPalette } from "./components/CommandPalette";
import { detectInputTools } from "./utils-extra";

// Lazy-loaded tool bundles for clean code-splitting
const lazyTool = <T extends Record<string, React.ComponentType<any>>>(
  loader: () => Promise<T>,
  exportName: keyof T
) => lazy(() => loader().then((mod) => ({ default: mod[exportName] })));

const DataPipelineTool = lazyTool(() => import("./tools/GeneralTools"), "DataPipelineTool");
const KeycodeInspectorTool = lazyTool(() => import("./tools/GeneralTools"), "KeycodeInspectorTool");

const JsonYamlTool = lazyTool(() => import("./tools/ConverterTools"), "JsonYamlTool");
const JsonTomlTool = lazyTool(() => import("./tools/ConverterTools"), "JsonTomlTool");
const JsonCsvTool = lazyTool(() => import("./tools/ConverterTools"), "JsonCsvTool");
const JsonXmlTool = lazyTool(() => import("./tools/ConverterTools"), "JsonXmlTool");
const EnvConverterTool = lazyTool(() => import("./tools/ConverterTools"), "EnvConverterTool");
const NumberBaseTool = lazyTool(() => import("./tools/ConverterTools"), "NumberBaseTool");
const DateTool = lazyTool(() => import("./tools/ConverterTools"), "DateTool");
const UnitTool = lazyTool(() => import("./tools/ConverterTools"), "UnitTool");
const ByteSizeTool = lazyTool(() => import("./tools/ConverterTools"), "ByteSizeTool");
const ColorConverterTool = lazyTool(() => import("./tools/ConverterTools"), "ColorConverterTool");

const TextToolkitTool = lazyTool(() => import("./tools/TextTools"), "TextToolkitTool");
const CaseConverterTool = lazyTool(() => import("./tools/TextTools"), "CaseConverterTool");
const ListComparerTool = lazyTool(() => import("./tools/TextTools"), "ListComparerTool");
const StringInspectorTool = lazyTool(() => import("./tools/TextTools"), "StringInspectorTool");
const TextDiffTool = lazyTool(() => import("./tools/TextTools"), "TextDiffTool");
const RegexTool = lazyTool(() => import("./tools/TextTools"), "RegexTool");

const JsonWorkbenchTool = lazyTool(() => import("./tools/FormatterTools"), "JsonWorkbenchTool");
const SqlFormatterTool = lazyTool(() => import("./tools/FormatterTools"), "SqlFormatterTool");
const XmlFormatterTool = lazyTool(() => import("./tools/FormatterTools"), "XmlFormatterTool");
const WebFormatterTool = lazyTool(() => import("./tools/FormatterTools"), "WebFormatterTool");
const MarkdownPreviewTool = lazyTool(() => import("./tools/FormatterTools"), "MarkdownPreviewTool");
const HtmlPreviewTool = lazyTool(() => import("./tools/FormatterTools"), "HtmlPreviewTool");
const SvgTools = lazyTool(() => import("./tools/FormatterTools"), "SvgTools");
const ImageTools = lazyTool(() => import("./tools/FormatterTools"), "ImageTools");
const CronTool = lazyTool(() => import("./tools/FormatterTools"), "CronTool");

const QrTool = lazyTool(() => import("./tools/EncoderTools"), "QrTool");
const UrlCoderTool = lazyTool(() => import("./tools/EncoderTools"), "UrlCoderTool");
const HtmlEntitiesTool = lazyTool(() => import("./tools/EncoderTools"), "HtmlEntitiesTool");
const BackslashEscapeTool = lazyTool(() => import("./tools/EncoderTools"), "BackslashEscapeTool");
const HexAsciiTool = lazyTool(() => import("./tools/EncoderTools"), "HexAsciiTool");
const Base64Tool = lazyTool(() => import("./tools/EncoderTools"), "Base64Tool");
const GzipTool = lazyTool(() => import("./tools/EncoderTools"), "GzipTool");
const AesCryptoTool = lazyTool(() => import("./tools/EncoderTools"), "AesCryptoTool");
const JwtTool = lazyTool(() => import("./tools/EncoderTools"), "JwtTool");
const CertificateTool = lazyTool(() => import("./tools/EncoderTools"), "CertificateTool");

const HashTool = lazyTool(() => import("./tools/GeneratorTools"), "HashTool");
const UuidTool = lazyTool(() => import("./tools/GeneratorTools"), "UuidTool");
const RandomStringTool = lazyTool(() => import("./tools/GeneratorTools"), "RandomStringTool");
const PasswordTool = lazyTool(() => import("./tools/GeneratorTools"), "PasswordTool");
const SshKeyTool = lazyTool(() => import("./tools/GeneratorTools"), "SshKeyTool");
const LoremTool = lazyTool(() => import("./tools/GeneratorTools"), "LoremTool");

const BasicInfoTool = lazyTool(() => import("./tools/NetworkTools"), "BasicInfoTool");
const DnsTool = lazyTool(() => import("./tools/NetworkTools"), "DnsTool");
const IpLookupTool = lazyTool(() => import("./tools/NetworkTools"), "IpLookupTool");
const UrlParserBuilderTool = lazyTool(() => import("./tools/NetworkTools"), "UrlParserBuilderTool");
const CidrCalculatorTool = lazyTool(() => import("./tools/NetworkTools"), "CidrCalculatorTool");
const HttpStatusTool = lazyTool(() => import("./tools/NetworkTools"), "HttpStatusTool");
const NetReferenceTool = lazyTool(() => import("./tools/NetworkTools"), "NetReferenceTool");
const HttpRequestTool = lazyTool(() => import("./tools/NetworkTools"), "HttpRequestTool");

const CliCheatsheetTool = lazyTool(() => import("./tools/CliTools"), "CliCheatsheetTool");
const CliCommandBuilderTool = lazyTool(() => import("./tools/CliTools"), "CliCommandBuilderTool");
const DockerComposeTool = lazyTool(() => import("./tools/CliTools"), "DockerComposeTool");
const ChmodCalculatorTool = lazyTool(() => import("./tools/CliTools"), "ChmodCalculatorTool");

type Theme = "system" | "light" | "dark";
type ResolvedTheme = "light" | "dark";

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash || "#/");
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return hash;
}

function usePreferredDark() {
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return prefersDark;
}

function App() {
  const hash = useHashRoute();
  const [query, setQuery] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("theme") as Theme) || "system");
  const prefersDark = usePreferredDark();
  const resolvedTheme: ResolvedTheme = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
  const selectedId = hash.match(/^#\/tools\/([^/?]+)/)?.[1] ?? "home";
  const selectedTool = selectedId === "home" ? undefined : toolById.get(selectedId);
  const { t, getToolTranslation, getCategoryTranslation, currentLocaleInfo } = useI18n();
  const { favorites, recents, recordVisit, openToolWithInput } = useToolTransfer();
  const [clipboardBanner, setClipboardBanner] = useState<{ text: string; matches: ReturnType<typeof detectInputTools> } | null>(null);
  const [clipboardEmptyNotice, setClipboardEmptyNotice] = useState(false);

  const inspectClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const matches = detectInputTools(text);
      if (matches.length > 0) {
        setClipboardBanner({ text, matches });
        setClipboardEmptyNotice(false);
      } else {
        setClipboardBanner(null);
        setClipboardEmptyNotice(true);
        window.setTimeout(() => setClipboardEmptyNotice(false), 2600);
      }
    } catch {
      setClipboardEmptyNotice(true);
      window.setTimeout(() => setClipboardEmptyNotice(false), 2600);
    }
  };

  useEffect(() => {
    localStorage.setItem("theme", theme);
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.themeMode = theme;
  }, [theme, resolvedTheme]);

  useEffect(() => {
    if (selectedTool) {
      recordVisit(selectedTool.id);
    }
  }, [selectedTool, recordVisit]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const favoriteTools = useMemo(
    () => favorites.map((id) => toolById.get(id)).filter((item): item is ToolDefinition => Boolean(item)),
    [favorites]
  );

  const recentTools = useMemo(
    () =>
      recents
        .filter((id) => !favorites.includes(id))
        .map((id) => toolById.get(id))
        .filter((item): item is ToolDefinition => Boolean(item)),
    [recents, favorites]
  );

  const grouped = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = normalized
      ? tools.filter((tool) => {
          const enTitle = tool.title.toLowerCase();
          const enSubtitle = tool.subtitle.toLowerCase();
          const loc = getToolTranslation(tool.id);
          const locTitle = loc.title.toLowerCase();
          const locSubtitle = loc.subtitle.toLowerCase();
          return (
            enTitle.includes(normalized) ||
            enSubtitle.includes(normalized) ||
            locTitle.includes(normalized) ||
            locSubtitle.includes(normalized) ||
            tool.id.toLowerCase().includes(normalized)
          );
        })
      : tools;
    return (Object.keys(categories) as ToolCategoryId[])
      .map((category) => ({
        id: category,
        title: getCategoryTranslation(category),
        tools: filtered.filter((tool) => tool.category === category),
      }))
      .filter((category) => category.tools.length);
  }, [query, getToolTranslation, getCategoryTranslation]);

  return (
    <ConfigProvider
      locale={currentLocaleInfo.antdLocale}
      theme={{
        algorithm: resolvedTheme === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: resolvedTheme === "dark" ? "#45f0d1" : "#006b5f",
          borderRadius: 8,
          fontFamily: '"IBM Plex Sans", "Aptos", "Segoe UI", sans-serif',
        },
      }}
    >
      <div className="app-shell">
        <aside className="sidebar">
          <div className="sidebar-header">
            <a className="brand" href="#/">
              <span className="brand-mark">D</span>
              <span>
                <strong>DevUtils Web</strong>
                <small>{t("nav.brandSubtitle")}</small>
              </span>
            </a>
            <div className="mobile-header-actions">
              <ThemeToggle theme={theme} setTheme={setTheme} compact />
            </div>
          </div>
          <LanguageDropdown />
          <div className="sidebar-quick-bar">
            <button type="button" className="clipboard-inspect-btn" onClick={inspectClipboard}>
              <Sparkles size={14} />
              <span>{t("common.inspectClipboard")}</span>
            </button>
          </div>
          {clipboardEmptyNotice && <div className="clipboard-hint-mini">{t("common.clipboardEmpty")}</div>}
          {clipboardBanner && (
            <div className="clipboard-detect-popover">
              {clipboardBanner.matches.slice(0, 3).map((m) => {
                const tool = toolById.get(m.toolId);
                if (!tool) return null;
                return (
                  <button
                    key={m.toolId}
                    type="button"
                    className="clipboard-detect-item"
                    onClick={() => {
                      openToolWithInput(tool.id, clipboardBanner.text);
                      setClipboardBanner(null);
                    }}
                  >
                    <tool.icon size={15} />
                    <span>
                      <strong>{getToolTranslation(tool.id).title}</strong>
                      <small>{m.reason}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <label className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("common.searchPlaceholder")}
            />
            <button
              type="button"
              className="sidebar-kbd"
              onClick={(e) => {
                e.preventDefault();
                setPaletteOpen(true);
              }}
              title="Command Palette"
            >
              ⌘K
            </button>
          </label>
          <nav className="nav-list">
            {!query.trim() && favoriteTools.length > 0 && (
              <section>
                <h2>
                  <Star size={11} style={{ marginRight: 5, verticalAlign: "-1px" }} />
                  {t("common.favorites")}
                </h2>
                {favoriteTools.map((tool) => (
                  <a key={`fav-${tool.id}`} className={selectedTool?.id === tool.id ? "active" : ""} href={tool.route}>
                    <tool.icon size={17} />
                    <span>{getToolTranslation(tool.id).title}</span>
                  </a>
                ))}
              </section>
            )}
            {!query.trim() && recentTools.length > 0 && (
              <section>
                <h2>
                  <Clock size={11} style={{ marginRight: 5, verticalAlign: "-1px" }} />
                  {t("common.recent")}
                </h2>
                {recentTools.map((tool) => (
                  <a key={`rec-${tool.id}`} className={selectedTool?.id === tool.id ? "active" : ""} href={tool.route}>
                    <tool.icon size={17} />
                    <span>{getToolTranslation(tool.id).title}</span>
                  </a>
                ))}
              </section>
            )}
            {grouped.map((category) => (
              <section key={category.id}>
                <h2>{category.title}</h2>
                {category.tools.map((tool) => (
                  <a key={tool.id} className={selectedTool?.id === tool.id ? "active" : ""} href={tool.route}>
                    <tool.icon size={17} />
                    <span>{getToolTranslation(tool.id).title}</span>
                  </a>
                ))}
              </section>
            ))}
          </nav>
          <div className="sidebar-footer">
            <ThemeToggle theme={theme} setTheme={setTheme} />
            <a href="https://github.com/chunyang-wen/sword" target="_blank" rel="noreferrer">
              <Github size={16} /> {t("common.source")}
            </a>
            <a href="https://x.com/ChunyangWen" target="_blank" rel="noreferrer">
              <Twitter size={16} /> {t("common.twitter")}
            </a>
          </div>
        </aside>
        <main className="workspace">
          {selectedTool ? <ToolPage tool={selectedTool} /> : <HomePage />}
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </ConfigProvider>
  );
}

function LanguageDropdown() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="sidebar-language-dropdown">
      <Select
        size="middle"
        value={locale}
        onChange={(val) => setLocale(val as Locale)}
        prefix={<Globe size={15} className="language-globe-icon" />}
        aria-label={t("common.language")}
        className="language-select ant-control"
        options={SUPPORTED_LOCALES.map((item) => ({
          value: item.code,
          label: item.label,
        }))}
        popupMatchSelectWidth={false}
      />
    </div>
  );
}

function ThemeToggle({
  theme,
  setTheme,
  compact = false,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className={`segmented theme-toggle ${compact ? "compact" : ""}`} aria-label={t("common.theme")}>
      {!compact && (
        <button type="button" className={theme === "system" ? "selected" : ""} onClick={() => setTheme("system")}>
          {t("common.auto")}
        </button>
      )}
      <button
        type="button"
        className={theme === "light" ? "selected" : ""}
        onClick={() => setTheme("light")}
        title={t("common.light")}
      >
        <Sun size={14} />
      </button>
      <button
        type="button"
        className={theme === "dark" ? "selected" : ""}
        onClick={() => setTheme("dark")}
        title={t("common.dark")}
      >
        <Moon size={14} />
      </button>
    </div>
  );
}

function SmartDetectPanel() {
  const { t, getToolTranslation } = useI18n();
  const { openToolWithInput } = useToolTransfer();
  const [draft, setDraft] = useState("");
  const suggestions = useMemo(() => detectInputTools(draft), [draft]);

  const handleClipboardPaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setDraft(text);
    } catch {
      // ignore permission denial
    }
  };

  return (
    <div className="smart-detect-panel">
      <div className="smart-detect-header">
        <div className="smart-detect-title">
          <Sparkles size={16} />
          <span>{t("home.smartDetectTitle")}</span>
        </div>
        <button type="button" className="secondary-action" onClick={handleClipboardPaste}>
          <ClipboardPaste size={15} /> {t("home.smartDetectPaste")}
        </button>
      </div>
      <textarea
        className="smart-detect-input"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t("home.smartDetectPlaceholder")}
        spellCheck={false}
      />
      {suggestions.length > 0 ? (
        <div className="smart-detect-suggestions">
          {suggestions.map((suggestion) => {
            const tool = toolById.get(suggestion.toolId);
            if (!tool) return null;
            const trans = getToolTranslation(tool.id);
            return (
              <button
                key={suggestion.toolId}
                type="button"
                className="smart-detect-chip"
                onClick={() => openToolWithInput(tool.id, draft)}
              >
                <tool.icon size={16} />
                <div>
                  <strong>{trans.title}</strong>
                  <span>{suggestion.reason}</span>
                </div>
                <em>{t("home.smartDetectOpen")} →</em>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="smart-detect-hint">{t("home.smartDetectEmpty")}</div>
      )}
    </div>
  );
}

function HomePage() {
  const { t, getToolTranslation, getCategoryTranslation } = useI18n();
  const totalTools = tools.length;
  const categoryList = Object.keys(categories) as ToolCategoryId[];

  const scrollToCategory = (id: ToolCategoryId) => {
    document.getElementById(`category-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="home">
      <div className="hero-panel">
        <div className="hero-kicker">{t("home.heroKicker")}</div>
        <h1>{t("home.heroTitle")}</h1>
        <p>{t("home.heroDesc")}</p>
        <div className="hero-meta">
          <span>{t("home.toolsCount", { count: totalTools })}</span>
          <span>{t("home.categoriesCount", { count: categoryList.length })}</span>
          <span>{t("home.browserResident")}</span>
          <a
            href="https://x.com/ChunyangWen"
            target="_blank"
            rel="noreferrer"
            style={{ display: "flex", alignItems: "center", gap: "4px", color: "inherit", textDecoration: "none" }}
          >
            <Twitter size={14} /> @ChunyangWen
          </a>
        </div>
      </div>

      <SmartDetectPanel />

      <div className="category-strip" aria-label={t("home.categoriesCount", { count: categoryList.length })}>
        {categoryList.map((id) => (
          <button key={id} type="button" onClick={() => scrollToCategory(id)} className="category-chip">
            <span>{getCategoryTranslation(id)}</span>
            <strong>{tools.filter((tool) => tool.category === id).length}</strong>
          </button>
        ))}
      </div>

      <div className="privacy-strip">
        <Check size={18} />
        <span>{t("home.privacyStrip")}</span>
      </div>

      {categoryList.map((id) => {
        const categoryTools = tools.filter((tool) => tool.category === id);
        return (
          <section className="tool-section" id={`category-${id}`} key={id}>
            <div className="section-heading">
              <h2>{getCategoryTranslation(id)}</h2>
              <span>{t("home.categoryToolsCount", { count: categoryTools.length })}</span>
            </div>
            <div className="home-grid">
              {categoryTools.map((tool) => (
                <a href={tool.route} className="tool-card" key={tool.id}>
                  <tool.icon size={22} />
                  <strong>{getToolTranslation(tool.id).title}</strong>
                  <span>{getToolTranslation(tool.id).subtitle}</span>
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ToolPage({ tool }: { tool: ToolDefinition }) {
  const { t, getToolTranslation } = useI18n();
  const { favorites, toggleFavorite } = useToolTransfer();
  const trans = getToolTranslation(tool.id);
  const isFav = favorites.includes(tool.id);

  return (
    <section className="tool-page">
      <header className="tool-header">
        <div>
          <h1>{trans.title}</h1>
          <p>{trans.subtitle}</p>
        </div>
        <div className="tool-header-actions">
          <button
            type="button"
            className={`icon-button favorite-btn ${isFav ? "active" : ""}`}
            onClick={() => toggleFavorite(tool.id)}
            title={isFav ? t("common.unpinFavorite") : t("common.pinFavorite")}
          >
            <Star size={18} fill={isFav ? "currentColor" : "none"} />
          </button>
          <span className="tool-header-icon">
            <tool.icon size={28} />
          </span>
        </div>
      </header>
      <Suspense fallback={<div className="notice">{t("common.loading")}</div>}>
        <ToolSwitch key={tool.id} id={tool.id} />
      </Suspense>
    </section>
  );
}

function ToolSwitch({ id }: { id: string }) {
  switch (id) {
    case "data-pipeline": return <DataPipelineTool />;
    case "keycode-inspector": return <KeycodeInspectorTool />;
    case "json-yaml": return <JsonYamlTool />;
    case "json-toml": return <JsonTomlTool />;
    case "json-csv": return <JsonCsvTool />;
    case "json-xml": return <JsonXmlTool />;
    case "env-converter": return <EnvConverterTool />;
    case "number-base": return <NumberBaseTool />;
    case "date-converter": return <DateTool />;
    case "unit-converter": return <UnitTool />;
    case "byte-size-converter": return <ByteSizeTool />;
    case "color-converter": return <ColorConverterTool />;
    case "text-toolkit": return <TextToolkitTool />;
    case "case-converter": return <CaseConverterTool />;
    case "list-comparer": return <ListComparerTool />;
    case "string-inspector": return <StringInspectorTool />;
    case "text-diff": return <TextDiffTool />;
    case "regex-matching": return <RegexTool />;
    case "json-formatter": return <JsonWorkbenchTool />;
    case "sql-formatter": return <SqlFormatterTool />;
    case "xml-formatter": return <XmlFormatterTool />;
    case "web-formatter": return <WebFormatterTool />;
    case "markdown-preview": return <MarkdownPreviewTool />;
    case "html-preview": return <HtmlPreviewTool />;
    case "svg-tools": return <SvgTools />;
    case "image-tools": return <ImageTools />;
    case "cron-job-parser": return <CronTool />;
    case "qr-coder": return <QrTool />;
    case "url-coder": return <UrlCoderTool />;
    case "html-entities": return <HtmlEntitiesTool />;
    case "backslash-escape": return <BackslashEscapeTool />;
    case "hex-ascii": return <HexAsciiTool />;
    case "base64-coder": return <Base64Tool />;
    case "gzip-coder": return <GzipTool />;
    case "aes-crypto": return <AesCryptoTool />;
    case "jwt-decoder": return <JwtTool />;
    case "certificate-decoder": return <CertificateTool />;
    case "hash-generator": return <HashTool />;
    case "uuid-generator": return <UuidTool />;
    case "random-string-generator": return <RandomStringTool />;
    case "password-generator": return <PasswordTool />;
    case "ssh-key-generator": return <SshKeyTool />;
    case "lorem-ipsum-generator": return <LoremTool />;
    case "basic-info": return <BasicInfoTool />;
    case "dns-lookup": return <DnsTool />;
    case "ip-lookup": return <IpLookupTool />;
    case "url-parser-builder": return <UrlParserBuilderTool />;
    case "cidr-calculator": return <CidrCalculatorTool />;
    case "http-status-codes": return <HttpStatusTool />;
    case "net-reference": return <NetReferenceTool />;
    case "cli-builder": return <HttpRequestTool />;
    case "cli-cheatsheet": return <CliCheatsheetTool />;
    case "cli-command-builder": return <CliCommandBuilderTool />;
    case "docker-compose-converter": return <DockerComposeTool />;
    case "chmod-calculator": return <ChmodCalculatorTool />;
    default: return <div className="notice">Tool not found.</div>;
  }
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <I18nProvider>
      <ToolTransferProvider>
        <App />
      </ToolTransferProvider>
    </I18nProvider>
  </React.StrictMode>
);
