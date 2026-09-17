import React, { createContext, useContext, useEffect, useState, useMemo } from "react";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import enUS from "antd/locale/en_US";
import zhCNLocale from "antd/locale/zh_CN";

import type { Locale, LocaleInfo, TranslationSchema } from "./types";
import { en } from "./locales/en";
import { zhCN } from "./locales/zh-CN";
import type { ToolCategoryId } from "../tools";

export * from "./types";

export const LOCALES: Record<Locale, TranslationSchema> = {
  en,
  "zh-CN": zhCN,
};

export const SUPPORTED_LOCALES: LocaleInfo[] = [
  {
    code: "en",
    label: "English",
    englishLabel: "English",
    antdLocale: enUS,
    dayjsLocale: "en",
  },
  {
    code: "zh-CN",
    label: "简体中文",
    englishLabel: "Chinese (Simplified)",
    antdLocale: zhCNLocale,
    dayjsLocale: "zh-cn",
  },
];

const LOCALE_STORAGE_KEY = "devutils_locale";

export function getInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved && saved in LOCALES) {
      return saved as Locale;
    }
  } catch {
    // ignore
  }

  if (typeof navigator !== "undefined" && navigator.language) {
    const navLang = navigator.language.toLowerCase();
    if (navLang.startsWith("zh")) {
      return "zh-CN";
    }
  }

  return "en";
}

export function formatString(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    return key in params ? String(params[key]) : match;
  });
}

export function resolveTranslation(
  dict: Record<string, any>,
  fallbackDict: Record<string, any>,
  keyPath: string,
  params?: Record<string, string | number>
): string {
  const keys = keyPath.split(".");
  let current: any = dict;
  let fallback: any = fallbackDict;

  for (const k of keys) {
    current = current?.[k];
    fallback = fallback?.[k];
  }

  const rawValue = typeof current === "string" ? current : typeof fallback === "string" ? fallback : keyPath;
  return formatString(rawValue, params);
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  currentLocaleInfo: LocaleInfo;
  t: (keyPath: string, params?: Record<string, string | number>) => string;
  translations: TranslationSchema;
  getToolTranslation: (toolId: string) => { title: string; subtitle: string };
  getCategoryTranslation: (categoryId: ToolCategoryId) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getInitialLocale);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, newLocale);
    } catch {
      // ignore
    }
  };

  const currentLocaleInfo = useMemo(() => {
    return SUPPORTED_LOCALES.find((l) => l.code === locale) || SUPPORTED_LOCALES[0];
  }, [locale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    dayjs.locale(currentLocaleInfo.dayjsLocale);
  }, [locale, currentLocaleInfo]);

  const translations = useMemo(() => {
    return LOCALES[locale] || LOCALES.en;
  }, [locale]);

  const t = useMemo(() => {
    const currentDict = LOCALES[locale] || LOCALES.en;
    const fallbackDict = LOCALES.en;
    return (keyPath: string, params?: Record<string, string | number>) => {
      return resolveTranslation(currentDict, fallbackDict, keyPath, params);
    };
  }, [locale]);

  const getToolTranslation = useMemo(() => {
    const currentDict = LOCALES[locale] || LOCALES.en;
    const fallbackDict = LOCALES.en;
    return (toolId: string) => {
      const toolTrans = currentDict.tools?.[toolId] || fallbackDict.tools?.[toolId];
      if (toolTrans) {
        return toolTrans;
      }
      return { title: toolId, subtitle: "" };
    };
  }, [locale]);

  const getCategoryTranslation = useMemo(() => {
    const currentDict = LOCALES[locale] || LOCALES.en;
    const fallbackDict = LOCALES.en;
    return (categoryId: ToolCategoryId) => {
      return currentDict.categories?.[categoryId] || fallbackDict.categories?.[categoryId] || categoryId;
    };
  }, [locale]);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      currentLocaleInfo,
      t,
      translations,
      getToolTranslation,
      getCategoryTranslation,
    }),
    [locale, currentLocaleInfo, t, translations, getToolTranslation, getCategoryTranslation]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return context;
}
