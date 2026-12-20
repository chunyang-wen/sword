import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Star, Clock, X } from "lucide-react";
import { tools, type ToolDefinition } from "../tools";
import { useI18n } from "../i18n";
import { useToolTransfer } from "../context/ToolTransferContext";

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, getToolTranslation, getCategoryTranslation } = useI18n();
  const { favorites, recents } = useToolTransfer();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const items = useMemo<ToolDefinition[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const favTools = favorites
        .map((id) => tools.find((item) => item.id === id))
        .filter((item): item is ToolDefinition => Boolean(item));
      const recentTools = recents
        .filter((id) => !favorites.includes(id))
        .map((id) => tools.find((item) => item.id === id))
        .filter((item): item is ToolDefinition => Boolean(item));
      const rest = tools.filter((item) => !favorites.includes(item.id) && !recents.includes(item.id));
      return [...favTools, ...recentTools, ...rest];
    }

    return tools.filter((tool) => {
      const loc = getToolTranslation(tool.id);
      const cat = getCategoryTranslation(tool.category).toLowerCase();
      return (
        tool.id.toLowerCase().includes(q) ||
        tool.title.toLowerCase().includes(q) ||
        tool.subtitle.toLowerCase().includes(q) ||
        loc.title.toLowerCase().includes(q) ||
        loc.subtitle.toLowerCase().includes(q) ||
        cat.includes(q)
      );
    });
  }, [query, favorites, recents, getToolTranslation, getCategoryTranslation]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const navigate = (tool: ToolDefinition) => {
    window.location.hash = tool.route;
    onClose();
  };

  if (!open) return null;

  return (
    <div className="palette-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t("common.search")}>
      <div className="palette-modal" onClick={(e) => e.stopPropagation()}>
        <div className="palette-input-row">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("common.commandPalettePlaceholder")}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
              } else if (e.key === "Enter" && items[selectedIndex]) {
                e.preventDefault();
                navigate(items[selectedIndex]);
              }
            }}
          />
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="palette-list">
          {items.length === 0 ? (
            <div className="palette-empty">{t("common.noResults")}</div>
          ) : (
            items.map((tool, index) => {
              const trans = getToolTranslation(tool.id);
              const isFav = favorites.includes(tool.id);
              const isRecent = !isFav && recents.includes(tool.id);
              return (
                <button
                  key={tool.id}
                  type="button"
                  className={`palette-item ${index === selectedIndex ? "selected" : ""}`}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => navigate(tool)}
                >
                  <tool.icon size={18} />
                  <div className="palette-item-text">
                    <strong>{trans.title}</strong>
                    <span>{trans.subtitle}</span>
                  </div>
                  <div className="palette-item-meta">
                    {isFav && <Star size={13} className="palette-star" />}
                    {isRecent && <Clock size={13} className="palette-recent" />}
                    <em>{getCategoryTranslation(tool.category)}</em>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="palette-footer">{t("common.commandPaletteHint")}</div>
      </div>
    </div>
  );
}
