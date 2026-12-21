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
    commandPalettePlaceholder: string;
    commandPaletteHint: string;
    noResults: string;
    favorites: string;
    recent: string;
    pinFavorite: string;
    unpinFavorite: string;
    sendToTool: string;
    inspectClipboard: string;
    clipboardEmpty: string;
    paste: string;
    sample: string;
    loadFile: string;
    regenerate: string;
    swap: string;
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
    beautify: string;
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
    length: string;
    count: string;
    uppercase: string;
    preview: string;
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
    smartDetectTitle: string;
    smartDetectPlaceholder: string;
    smartDetectEmpty: string;
    smartDetectPaste: string;
    smartDetectOpen: string;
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
      invalidImage: string;
    };
    basicInfo: {
      actions: string;
      refreshMetrics: string;
      refreshIp: string;
      refreshing: string;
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
      rawUserAgent: string;
      copyUserAgent: string;
      myIpAddress: string;
      browserAndOs: string;
      screenAndViewport: string;
      connectionStatus: string;
      online: string;
      offline: string;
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
      viewInline: string;
      viewSplit: string;
      viewUnified: string;
      ignoreWhitespace: string;
      ignoreCase: string;
      exportPatch: string;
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
      copyCommand: string;
      moreInfo: string;
    };
    statusCodes: {
      filterPlaceholder: string;
    };
    jwt: {
      tokenInput: string;
      modeInspect: string;
      modeSign: string;
      header: string;
      payload: string;
      signature: string;
      secretKey: string;
      algorithm: string;
      verifySignature: string;
      signatureValid: string;
      signatureInvalid: string;
      signToken: string;
      statusValid: string;
      statusExpired: string;
      statusNotYetValid: string;
      statusNoExpiry: string;
    };
    json: {
      modeFormat: string;
      modeTree: string;
      modePath: string;
      modeTypes: string;
      indent: string;
      sortKeys: string;
      jsonPathPlaceholder: string;
      targetLanguage: string;
      rootName: string;
    };
    cron: {
      buildExpression: string;
      parseExpression: string;
      generatedExpression: string;
      description: string;
      nextRuns: string;
      schedule: string;
      useExpression: string;
      minute: string;
      hour: string;
      day: string;
      month: string;
      interval: string;
      weekdays: string;
    };
    date: {
      date: string;
      time: string;
      timestampInput: string;
      timeZone: string;
      nowButton: string;
    };
    hash: {
      hmacSecret: string;
      hmacPlaceholder: string;
      dropFileTitle: string;
      dropFileHint: string;
      fileDigests: string;
    };
    base64: {
      altchars: string;
      uploadFile: string;
      imagePreview: string;
    };
    http: {
      importCurl: string;
      importCurlPlaceholder: string;
      applyCurl: string;
      method: string;
      url: string;
      headers: string;
      addHeader: string;
      body: string;
      basicAuth: string;
      timeout: string;
      outputFile: string;
      followRedirects: string;
      skipTls: string;
      compressed: string;
    };
    urlBuilder: {
      fullUrl: string;
      protocol: string;
      hostname: string;
      port: string;
      pathname: string;
      hash: string;
      username: string;
      password: string;
      queryParams: string;
      addParam: string;
      parsedJson: string;
    };
    cidr: {
      cidrInput: string;
      networkInfo: string;
      binaryView: string;
    };
    chmod: {
      octal: string;
      symbolic: string;
      command: string;
      owner: string;
      group: string;
      publicLabel: string;
      special: string;
      read: string;
      write: string;
      execute: string;
      targetPath: string;
    };
    cliBuilder: {
      tool: string;
      targetOs: string;
      docs: string;
      repo: string;
      generatedCommand: string;
      flagReference: string;
    };
    cert: {
      website: string;
      port: string;
      retrieve: string;
      retrieving: string;
      pemLabel: string;
      pemPlaceholder: string;
    };
    ssh: {
      algorithm: string;
      keyLength: string;
      comment: string;
      passphrase: string;
      generateButton: string;
      generating: string;
      publicKey: string;
      privateKey: string;
      localNotice: string;
    };
    env: {
      format: string;
      resourceName: string;
      modeFromEnv: string;
      modeFromJson: string;
    };
    byteSize: {
      value: string;
      unit: string;
      siUnits: string;
      iecUnits: string;
      transferTimes: string;
    };
    gzip: {
      compress: string;
      decompress: string;
      algorithm: string;
      encoding: string;
      stats: string;
    };
    aes: {
      encrypt: string;
      decrypt: string;
      passphrase: string;
      passphrasePlaceholder: string;
      runEncrypt: string;
      runDecrypt: string;
      localHint: string;
    };
    svg: {
      componentName: string;
      optimized: string;
      dataUri: string;
      jsx: string;
      bgToggle: string;
    };
    keycode: {
      promptTitle: string;
      promptSubtitle: string;
      history: string;
      snippet: string;
      modifiers: string;
    };
    pipeline: {
      addStep: string;
      presets: string;
      recipe: string;
      emptyRecipe: string;
      stepPreview: string;
    };
    listCompare: {
      listA: string;
      listB: string;
      intersection: string;
      onlyA: string;
      onlyB: string;
      union: string;
      symmetricDiff: string;
    };
    imageTools: {
      dropTitle: string;
      dropSubtitle: string;
      format: string;
      quality: string;
      maxWidth: string;
      downloadCompressed: string;
    };
    netRef: {
      portsTab: string;
      mimeTab: string;
      filterPlaceholder: string;
    };
  };
}
