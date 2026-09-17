import type { TranslationSchema } from "../types";

export const en: TranslationSchema = {
  common: {
    search: "Search",
    searchPlaceholder: "Search tools",
    auto: "Auto",
    light: "Light",
    dark: "Dark",
    theme: "Theme",
    language: "Language",
    copy: "Copy",
    copied: "Copied!",
    clear: "Clear",
    reset: "Reset",
    download: "Download",
    upload: "Upload",
    generate: "Generate",
    convert: "Convert",
    convertTo: "Convert to {target}",
    encode: "Encode",
    decode: "Decode",
    format: "Format",
    minify: "Minify",
    input: "Input",
    output: "Output",
    actions: "Actions",
    configuration: "Configuration",
    options: "Options",
    loading: "Loading...",
    error: "Error",
    success: "Success",
    tools: "tools",
    categories: "categories",
    openInNewTab: "Open in new tab",
    source: "Source",
    twitter: "Twitter",
  },
  nav: {
    brandTitle: "DevUtils Web",
    brandSubtitle: "Local-first toolbox",
  },
  home: {
    heroKicker: "Developer Workbench",
    heroTitle: "Local-first utilities for the daily engineering loop.",
    heroDesc:
      "Format payloads, transform text, decode tokens, generate secrets, and inspect web data without sending inputs to an app server.",
    toolsCount: "{count} tools",
    categoriesCount: "{count} categories",
    browserResident: "Browser resident",
    privacyStrip:
      "Local-first by default. DNS Lookup is the only ready tool that calls an external API, and it uses explicit DNS-over-HTTPS.",
    viewCategory: "View category",
    categoryToolsCount: "{count} tools",
  },
  categories: {
    general: "General",
    converters: "Converters",
    text: "Text",
    formatters: "Formatters",
    encoders: "Encoders / Decoders",
    generators: "Generators",
    network: "Network",
    cli: "CLI",
  },
  tools: {
    "basic-info": {
      title: "Basic Info",
      subtitle: "Inspect IP, location, browser, and device metrics",
    },
    "json-yaml": {
      title: "JSON ⇄ YAML",
      subtitle: "Convert payloads between formats",
    },
    "number-base": {
      title: "Number Base",
      subtitle: "Translate values across bases",
    },
    "date-converter": {
      title: "Date Converter",
      subtitle: "Switch between date formats",
    },
    "unit-converter": {
      title: "Unit Converter",
      subtitle: "Convert length, mass, temperature, area, and volume",
    },
    "text-toolkit": {
      title: "Text Toolkit",
      subtitle: "Delimiter, trimming, sorting, and case transforms",
    },
    "string-inspector": {
      title: "String Inspector",
      subtitle: "Inspect length, bytes, lines, code points, and invisible characters",
    },
    "text-diff": {
      title: "Text Diff",
      subtitle: "Compare two texts side by side",
    },
    "regex-matching": {
      title: "Regex Matching",
      subtitle: "Inspect matches and replacements",
    },
    "json-formatter": {
      title: "JSON Formatter",
      subtitle: "Beautify and validate JSON payloads",
    },
    "json-csv": {
      title: "JSON ⇄ CSV",
      subtitle: "Convert arrays and tabular data between JSON and CSV",
    },
    "sql-formatter": {
      title: "SQL Formatter",
      subtitle: "Apply readable SQL styling",
    },
    "xml-formatter": {
      title: "XML Formatter",
      subtitle: "Indent XML documents",
    },
    "web-formatter": {
      title: "Web Formatter",
      subtitle: "Beautify or minify HTML, CSS, and JavaScript",
    },
    "markdown-preview": {
      title: "Markdown Preview",
      subtitle: "Render Markdown locally with copyable HTML output",
    },
    "html-preview": {
      title: "HTML Preview",
      subtitle: "Render HTML in a sandboxed preview frame",
    },
    "cron-job-parser": {
      title: "Cron Job Parser",
      subtitle: "Translate cron expressions",
    },
    "qr-coder": {
      title: "QR Code",
      subtitle: "Encode and decode QR Codes",
    },
    "url-coder": {
      title: "URL",
      subtitle: "Percent-encode and decode",
    },
    "html-entities": {
      title: "HTML Entities",
      subtitle: "Encode and decode HTML entities",
    },
    "backslash-escape": {
      title: "Backslash Escape",
      subtitle: "Escape and unescape backslash sequences",
    },
    "hex-ascii": {
      title: "Hex ⇄ ASCII",
      subtitle: "Convert text and byte-oriented hex strings",
    },
    "base64-coder": {
      title: "Base64",
      subtitle: "Transform Base64 content",
    },
    "jwt-decoder": {
      title: "JWT",
      subtitle: "Inspect token contents",
    },
    "certificate-decoder": {
      title: "Certificate",
      subtitle: "Retrieve and decode PEM certificates",
    },
    "color-converter": {
      title: "Color Converter",
      subtitle: "Convert HEX, RGB, and HSL colors",
    },
    "hash-generator": {
      title: "Hash",
      subtitle: "Compute common digests",
    },
    "uuid-generator": {
      title: "UUID",
      subtitle: "Generate unique identifiers",
    },
    "random-string-generator": {
      title: "Random String",
      subtitle: "Generate random strings, tokens, and fixture values",
    },
    "password-generator": {
      title: "Password",
      subtitle: "Create secure passwords",
    },
    "ssh-key-generator": {
      title: "SSH Key",
      subtitle: "Generate WebCrypto key pairs",
    },
    "lorem-ipsum-generator": {
      title: "Lorem Ipsum",
      subtitle: "Generate placeholder text",
    },
    "dns-lookup": {
      title: "DNS Lookup",
      subtitle: "Query records through DNS-over-HTTPS",
    },
    "ip-lookup": {
      title: "IP Geolocation",
      subtitle: "Check Geolocation and ISP info for any IP address",
    },
    "url-parser-builder": {
      title: "URL Parser",
      subtitle: "Parse and build URLs",
    },
    "http-status-codes": {
      title: "HTTP Status",
      subtitle: "HTTP status code reference",
    },
    "cli-cheatsheet": {
      title: "CLI Cheatsheet",
      subtitle: "Simplified man pages for commands",
    },
    "cli-builder": {
      title: "HTTP Request",
      subtitle: "Build HTTP requests in curl, wget, and Python",
    },
  },
  toolDetails: {
    qr: {
      modeGenerate: "Generate",
      modeScan: "Scan",
      textPlaceholder: "Enter text or URL to generate QR code...",
      textToEncode: "Text to Encode",
      qrOutput: "QR Code Output",
      enterTextForPreview: "Enter text to generate preview",
      uploadZoneTitle: "Upload QR Code Image",
      uploadZoneSubtitle: "Drag and drop or click to browse",
      noQrFound: "No QR code found.",
      downloadTitle: "Download QR Code",
    },
    basicInfo: {
      actions: "Actions",
      refreshMetrics: "Refresh Metrics",
      geolocationTitle: "Geolocation Details",
      visualMapTitle: "Visual Map Details",
      openGoogleMaps: "Open in Google Maps",
      openOsm: "Open in OpenStreetMap",
      coordinates: "Coordinates",
      noCoordinates: "No coordinates available to generate maps.",
      ipAddress: "IP Address",
      location: "Location",
      ispOrg: "ISP / Organization",
      asn: "ASN",
      postalCode: "Postal Code",
      timezone: "Timezone",
      browserMetrics: "Browser Metrics",
      deviceMetrics: "Device Metrics",
      batteryMetrics: "Battery Metrics",
      copyAll: "Copy all details",
    },
    diff: {
      identical: "IDENTICAL",
      changed: "CHANGED",
      originalText: "Original Text",
      changedText: "Changed Text",
      differencesFound: "Differences Found",
      noDifferences: "No differences found",
      legendDelete: "Removed",
      legendInsert: "Added",
    },
    dns: {
      hostname: "Hostname",
      recordType: "Record Type",
      lookupButton: "Lookup with Cloudflare DoH",
    },
    ipLookup: {
      ipInputLabel: "IP Address",
      ipPlaceholder: "e.g. 8.8.8.8, 2606:4700:4700::1111, or leave empty for your current IP",
      lookupButton: "Lookup IP",
      searching: "Searching...",
      geoBlockedNoticeTitle: "Geolocation Blocked by Browser/Adblocker",
      geoBlockedNoticeDesc:
        "Adblockers or browser shields are blocking the geolocation providers (ipapi.co / ipinfo.io). Your IP was resolved via a basic fallback, but location metadata is unavailable.",
    },
    cheatsheet: {
      platform: "Platform",
      command: "Command",
      commandPlaceholder: "e.g. tar, ls, grep",
      typeCommandPrompt: "Type a command to view its cheatsheet.",
    },
    statusCodes: {
      filterPlaceholder: "Filter status codes...",
    },
    jwt: {
      tokenInput: "JWT Token",
      header: "Header",
      payload: "Payload",
      signature: "Signature",
    },
  },
};
