import type { Locale as AntdLocale } from "antd/es/locale";
import type { ToolCategoryId } from "../tools";

export type Locale = "en" | "zh-CN";

export interface LocaleInfo {
  code: Locale;
  label: string;
  englishLabel: string;
  antdLocale: AntdLocale;
  dayjsLocale: string;
}

export interface TranslationSchema {
  common: {
    search: string;
    searchPlaceholder: string;
    auto: string;
    light: string;
    dark: string;
    theme: string;
    language: string;
    copy: string;
    copied: string;
    clear: string;
    reset: string;
    download: string;
    upload: string;
    generate: string;
    convert: string;
    convertTo: string;
    encode: string;
    decode: string;
    format: string;
    minify: string;
    input: string;
    output: string;
    actions: string;
    configuration: string;
    options: string;
    loading: string;
    error: string;
    success: string;
    tools: string;
    categories: string;
    openInNewTab: string;
    source: string;
    twitter: string;
  };
  nav: {
    brandTitle: string;
    brandSubtitle: string;
  };
  home: {
    heroKicker: string;
    heroTitle: string;
    heroDesc: string;
    toolsCount: string;
    categoriesCount: string;
    browserResident: string;
    privacyStrip: string;
    viewCategory: string;
    categoryToolsCount: string;
  };
  categories: Record<ToolCategoryId, string>;
  tools: Record<
    string,
    {
      title: string;
      subtitle: string;
    }
  >;
  toolDetails: {
    qr: {
      modeGenerate: string;
      modeScan: string;
      textPlaceholder: string;
      textToEncode: string;
      qrOutput: string;
      enterTextForPreview: string;
      uploadZoneTitle: string;
      uploadZoneSubtitle: string;
      noQrFound: string;
      downloadTitle: string;
    };
    basicInfo: {
      actions: string;
      refreshMetrics: string;
      geolocationTitle: string;
      visualMapTitle: string;
      openGoogleMaps: string;
      openOsm: string;
      coordinates: string;
      noCoordinates: string;
      ipAddress: string;
      location: string;
      ispOrg: string;
      asn: string;
      postalCode: string;
      timezone: string;
      browserMetrics: string;
      deviceMetrics: string;
      batteryMetrics: string;
      copyAll: string;
    };
    diff: {
      identical: string;
      changed: string;
      originalText: string;
      changedText: string;
      differencesFound: string;
      noDifferences: string;
      legendDelete: string;
      legendInsert: string;
    };
    dns: {
      hostname: string;
      recordType: string;
      lookupButton: string;
    };
    ipLookup: {
      ipInputLabel: string;
      ipPlaceholder: string;
      lookupButton: string;
      searching: string;
      geoBlockedNoticeTitle: string;
      geoBlockedNoticeDesc: string;
    };
    cheatsheet: {
      platform: string;
      command: string;
      commandPlaceholder: string;
      typeCommandPrompt: string;
    };
    statusCodes: {
      filterPlaceholder: string;
    };
    jwt: {
      tokenInput: string;
      header: string;
      payload: string;
      signature: string;
    };
  };
}
