import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const FAVORITES_KEY = "devutils_favorites_v1";
const RECENTS_KEY = "devutils_recents_v1";
const SCRATCHPAD_PREFIX = "devutils_scratch_";

function readJsonArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

interface ToolTransferContextValue {
  favorites: string[];
  recents: string[];
  toggleFavorite: (toolId: string) => void;
  recordVisit: (toolId: string) => void;
  openToolWithInput: (toolId: string, value: string) => void;
  consumePendingInput: (toolId: string) => string | undefined;
  transferVersion: number;
}

const ToolTransferContext = createContext<ToolTransferContextValue | null>(null);

export function ToolTransferProvider({ children }: { children: React.ReactNode }) {
  const [favorites, setFavorites] = useState<string[]>(() => readJsonArray(FAVORITES_KEY));
  const [recents, setRecents] = useState<string[]>(() => readJsonArray(RECENTS_KEY));
  const pendingRef = useRef<Map<string, string>>(new Map());
  const [transferVersion, setTransferVersion] = useState(0);

  const toggleFavorite = useCallback((toolId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [toolId, ...prev];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const recordVisit = useCallback((toolId: string) => {
    setRecents((prev) => {
      const next = [toolId, ...prev.filter((id) => id !== toolId)].slice(0, 6);
      try {
        localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const openToolWithInput = useCallback((toolId: string, value: string) => {
    pendingRef.current.set(toolId, value);
    try {
      sessionStorage.setItem(`${SCRATCHPAD_PREFIX}${toolId}`, value);
    } catch {
      // ignore
    }
    setTransferVersion((v) => v + 1);
    window.location.hash = `#/tools/${toolId}`;
  }, []);

  const consumePendingInput = useCallback((toolId: string) => {
    const val = pendingRef.current.get(toolId);
    if (val !== undefined) {
      pendingRef.current.delete(toolId);
    }
    return val;
  }, []);

  const value = useMemo(
    () => ({
      favorites,
      recents,
      toggleFavorite,
      recordVisit,
      openToolWithInput,
      consumePendingInput,
      transferVersion,
    }),
    [favorites, recents, toggleFavorite, recordVisit, openToolWithInput, consumePendingInput, transferVersion]
  );

  return <ToolTransferContext.Provider value={value}>{children}</ToolTransferContext.Provider>;
}

export function useToolTransfer() {
  const ctx = useContext(ToolTransferContext);
  if (!ctx) throw new Error("useToolTransfer must be used within ToolTransferProvider");
  return ctx;
}

export function useToolInput(toolId: string, defaultValue: string) {
  const { consumePendingInput, transferVersion } = useToolTransfer();

  const [value, setValueState] = useState<string>(() => {
    const pending = consumePendingInput(toolId);
    if (pending !== undefined) return pending;
    try {
      const saved = sessionStorage.getItem(`${SCRATCHPAD_PREFIX}${toolId}`);
      if (saved !== null) return saved;
    } catch {
      // ignore
    }
    return defaultValue;
  });

  useEffect(() => {
    const pending = consumePendingInput(toolId);
    if (pending !== undefined) {
      setValueState(pending);
    }
  }, [toolId, transferVersion, consumePendingInput]);

  const setValue = useCallback(
    (next: string) => {
      setValueState(next);
      try {
        sessionStorage.setItem(`${SCRATCHPAD_PREFIX}${toolId}`, next);
      } catch {
        // ignore
      }
    },
    [toolId]
  );

  return [value, setValue] as const;
}
