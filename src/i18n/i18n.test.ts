import { describe, it, expect, beforeEach } from "vitest";
import { formatString, resolveTranslation, getInitialLocale, LOCALES, SUPPORTED_LOCALES } from "./index";
import { tools, categories } from "../tools";

const mockStore = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => mockStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    mockStore.set(key, value);
  },
  removeItem: (key: string) => {
    mockStore.delete(key);
  },
  clear: () => {
    mockStore.clear();
  },
};

Object.defineProperty(globalThis, "localStorage", {
  value: localStorageMock,
  writable: true,
});

describe("i18n system", () => {
  beforeEach(() => {
    localStorageMock.clear();
  });

  it("formats strings with parameter replacement", () => {
    expect(formatString("Found {count} items for {user}", { count: 5, user: "Alice" })).toBe(
      "Found 5 items for Alice"
    );
    expect(formatString("No params")).toBe("No params");
  });

  it("resolves direct and nested translation keys", () => {
    const dict = {
      common: { copy: "Copy", welcome: "Hello {name}" },
    };
    const fallback = {
      common: { copy: "Copy Fallback", welcome: "Hello {name}", other: "Other" },
    };

    expect(resolveTranslation(dict, fallback, "common.copy")).toBe("Copy");
    expect(resolveTranslation(dict, fallback, "common.welcome", { name: "Bob" })).toBe("Hello Bob");
    expect(resolveTranslation(dict, fallback, "common.other")).toBe("Other");
    expect(resolveTranslation(dict, fallback, "missing.key")).toBe("missing.key");
  });

  it("contains all tools in both en and zh-CN dictionaries", () => {
    const enTools = LOCALES.en.tools;
    const zhTools = LOCALES["zh-CN"].tools;
    expect(tools.length).toBeGreaterThanOrEqual(55);

    for (const tool of tools) {
      expect(enTools[tool.id], `English tool missing for ${tool.id}`).toBeDefined();
      expect(enTools[tool.id].title).toBeTruthy();
      expect(enTools[tool.id].subtitle).toBeTruthy();

      expect(zhTools[tool.id], `Chinese tool missing for ${tool.id}`).toBeDefined();
      expect(zhTools[tool.id].title).toBeTruthy();
      expect(zhTools[tool.id].subtitle).toBeTruthy();
    }
  });

  it("contains all categories in both en and zh-CN dictionaries", () => {
    const categoryKeys = Object.keys(categories) as Array<keyof typeof categories>;

    for (const cat of categoryKeys) {
      expect(LOCALES.en.categories[cat], `English category missing for ${cat}`).toBeDefined();
      expect(LOCALES["zh-CN"].categories[cat], `Chinese category missing for ${cat}`).toBeDefined();
    }
  });

  it("detects initial locale correctly with localStorage", () => {
    localStorageMock.setItem("devutils_locale", "zh-CN");
    expect(getInitialLocale()).toBe("zh-CN");

    localStorageMock.setItem("devutils_locale", "en");
    expect(getInitialLocale()).toBe("en");
  });

  it("defines supported locales properly", () => {
    expect(SUPPORTED_LOCALES.map((l) => l.code)).toEqual(["en", "zh-CN"]);
  });
});
