import React, { useEffect, useMemo, useState } from "react";
import { AutoComplete, Segmented, Select } from "antd";
import {
  Check,
  Clipboard,
  Cpu,
  Globe,
  MapPin,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wifi,
} from "lucide-react";
import { useI18n } from "../i18n";
import { useToolInput } from "../context/ToolTransferContext";
import { CopyButton, Output, safeCopyText } from "../components/ToolChrome";
import {
  buildUrlFromParts,
  dnsLookup,
  httpStatuses,
  parseUrl,
  parseUrlParts,
  type ParsedUrlData,
  type Result,
} from "../utils";
import {
  buildHttpCommands,
  calculateCidr,
  parseCurlCommand,
  type HttpRequestState,
} from "../utils-extra";
import { COMMON_MIME_TYPES, COMMON_PORTS } from "../utils-pro";

const dnsRecordOptions = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA"].map((record) => ({
  value: record,
  label: record,
}));

const COMMON_HTTP_HEADERS = [
  "Accept",
  "Authorization",
  "Content-Type",
  "Cache-Control",
  "User-Agent",
  "Proxy-Authorization",
  "X-Requested-With",
  "X-API-Key",
  "Origin",
  "Referer",
].map((value) => ({ value }));

/* =========================================================================
 * DNS Lookup
 * ========================================================================= */

export function DnsTool() {
  const { t } = useI18n();
  const [name, setName] = useToolInput("dns-lookup", "example.com");
  const [type, setType] = useState("A");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result<string>>({ ok: true, value: "" });

  const runLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const res = await dnsLookup(name, type);
      setResult(res);
    } catch (error) {
      setResult({ ok: false, error: String(error) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tool-grid two">
      <div className="options-block">
        <div className="field-header">
          <span>{t("common.configuration")}</span>
        </div>
        <form className="options-container" onSubmit={runLookup}>
          <label className="field">
            <span>{t("toolDetails.dns.hostname")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("toolDetails.dns.recordType")}</span>
            <Select className="ant-control" size="large" value={type} onChange={setType} options={dnsRecordOptions} />
          </label>
          <button type="submit" className="primary-action" disabled={loading}>
            {loading ? t("common.loading") : t("toolDetails.dns.lookupButton")}
          </button>
        </form>
      </div>
      <Output result={result} />
    </div>
  );
}

/* =========================================================================
 * HTTP Status Codes
 * ========================================================================= */

export function HttpStatusTool() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const rows = httpStatuses.filter(([code, title]) => `${code} ${title}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <div className="search-box-wide">
        <Search size={18} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("toolDetails.statusCodes.filterPlaceholder")} />
      </div>
      <div className="status-grid">
        {rows.map(([code, title]) => (
          <div key={code}>
            <strong data-status={code}>{code}</strong>
            <span>{title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =========================================================================
 * Well-Known Ports & MIME Types Reference
 * ========================================================================= */

export function NetReferenceTool() {
  const { t } = useI18n();
  const [tab, setTab] = useState<"ports" | "mime">("ports");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const ports = useMemo(
    () => COMMON_PORTS.filter(([port, proto, name, desc]) => `${port} ${proto} ${name} ${desc}`.toLowerCase().includes(q)),
    [q]
  );

  const mimes = useMemo(
    () => COMMON_MIME_TYPES.filter(([ext, mime, desc]) => `${ext} ${mime} ${desc}`.toLowerCase().includes(q)),
    [q]
  );

  return (
    <div className="stacked-tool">
      <div className="controls-panel horizontal">
        <div className="option-item" style={{ maxWidth: 320 }}>
          <Segmented
            className="ant-control compact-segmented"
            block
            size="large"
            value={tab}
            onChange={(val) => setTab(val as "ports" | "mime")}
            options={[
              { value: "ports", label: t("toolDetails.netRef.portsTab") },
              { value: "mime", label: t("toolDetails.netRef.mimeTab") },
            ]}
          />
        </div>
        <div className="search-box-wide" style={{ flex: 1, marginBottom: 0 }}>
          <Search size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("toolDetails.netRef.filterPlaceholder")} />
        </div>
      </div>

      {tab === "ports" ? (
        <div className="reference-grid">
          {ports.map(([port, proto, name, desc]) => (
            <div key={`${port}-${name}`} className="reference-card">
              <div className="reference-card-top">
                <strong>:{port}</strong>
                <span className="status-pill badge-neutral" style={{ padding: "2px 8px" }}>{proto}</span>
                <CopyButton value={String(port)} />
              </div>
              <div className="reference-card-title">{name}</div>
              <div className="reference-card-desc">{desc}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="reference-grid">
          {mimes.map(([ext, mime, desc]) => (
            <div key={`${ext}-${mime}`} className="reference-card">
              <div className="reference-card-top">
                <code>{ext}</code>
                <CopyButton value={mime} />
              </div>
              <div className="reference-card-title" style={{ fontFamily: "var(--font-mono)", fontSize: "0.86rem" }}>{mime}</div>
              <div className="reference-card-desc">{desc}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================================================
 * Basic Info Tool (Fixed Battery Cleanup + Live Viewport/Online + i18n)
 * ========================================================================= */

export function BasicInfoTool() {
  const { t } = useI18n();
  const [ipData, setIpData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  const [geoBlocked, setGeoBlocked] = useState(false);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  const fetchIp = async () => {
    setLoading(true);
    setError(null);
    setGeoBlocked(false);
    try {
      const res = await fetch("https://ipapi.co/json/");
      if (!res.ok) throw new Error("ipapi failed");
      const data = await res.json();
      if (data.error) throw new Error(data.reason || "ipapi error");
      setIpData({
        ip: data.ip,
        city: data.city,
        region: data.region,
        country: data.country_name,
        countryCode: data.country_code,
        postal: data.postal,
        lat: data.latitude,
        lon: data.longitude,
        timezone: data.timezone,
        org: data.org,
        asn: data.asn,
      });
    } catch {
      try {
        const res = await fetch("https://ipinfo.io/json");
        if (!res.ok) throw new Error("ipinfo failed");
        const data = await res.json();
        const [lat, lon] = (data.loc || "").split(",");
        setIpData({
          ip: data.ip,
          city: data.city,
          region: data.region,
          country: data.country,
          postal: data.postal,
          lat: lat !== undefined && lat !== "" ? parseFloat(lat) : undefined,
          lon: lon !== undefined && lon !== "" ? parseFloat(lon) : undefined,
          timezone: data.timezone,
          org: data.org,
        });
      } catch {
        try {
          const ipifyRes = await fetch("https://api.ipify.org?format=json");
          if (ipifyRes.ok) {
            const ipifyData = await ipifyRes.json();
            setIpData({ ip: ipifyData.ip, city: "N/A", region: "N/A", country: "N/A", org: "N/A" });
            setGeoBlocked(true);
            return;
          }
        } catch {
          // ignore
        }
        setError("Failed to fetch IP and location information. Geolocation APIs may be blocked by your adblocker or Brave Shields.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIp();

    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener("resize", onResize);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    let batteryObj: any = null;
    let updateBattery: (() => void) | null = null;
    let active = true;

    if (typeof (navigator as any).getBattery === "function") {
      (navigator as any).getBattery().then((batt: any) => {
        if (!active) return;
        batteryObj = batt;
        updateBattery = () => {
          setBattery({ level: Math.round(batt.level * 100), charging: batt.charging });
        };
        updateBattery();
        batt.addEventListener("levelchange", updateBattery);
        batt.addEventListener("chargingchange", updateBattery);
      }).catch(() => {});
    }

    return () => {
      active = false;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (batteryObj && updateBattery) {
        batteryObj.removeEventListener("levelchange", updateBattery);
        batteryObj.removeEventListener("chargingchange", updateBattery);
      }
    };
  }, []);

  const ua = navigator.userAgent;
  const parsedUa = useMemo(() => {
    let browserName = "Unknown Browser";
    let browserVersion = "Unknown";
    let osName = "Unknown OS";
    let osVersion = "Unknown";

    if (/Windows NT 10.0/.test(ua)) { osName = "Windows"; osVersion = "10 / 11"; }
    else if (/Windows NT 6.3/.test(ua)) { osName = "Windows"; osVersion = "8.1"; }
    else if (/Windows NT 6.2/.test(ua)) { osName = "Windows"; osVersion = "8"; }
    else if (/Windows NT 6.1/.test(ua)) { osName = "Windows"; osVersion = "7"; }
    else if (/Macintosh;.*Mac OS X (\d+)[_.](\d+)/.test(ua)) {
      const match = ua.match(/Mac OS X (\d+)[_.](\d+)/);
      osName = "macOS";
      osVersion = match ? `${match[1]}.${match[2]}` : "OS X";
    } else if (/iPhone;.*CPU iPhone OS (\d+)[_.](\d+)/.test(ua)) {
      const match = ua.match(/CPU iPhone OS (\d+)[_.](\d+)/);
      osName = "iOS";
      osVersion = match ? `${match[1]}.${match[2]}` : "";
    } else if (/iPad;.*CPU OS (\d+)[_.](\d+)/.test(ua)) {
      const match = ua.match(/CPU OS (\d+)[_.](\d+)/);
      osName = "iPadOS";
      osVersion = match ? `${match[1]}.${match[2]}` : "";
    } else if (/Android (\d+)/.test(ua)) {
      const match = ua.match(/Android (\d+)/);
      osName = "Android";
      osVersion = match ? match[1] : "";
    } else if (/Linux/.test(ua)) {
      osName = "Linux";
    }

    if (/OPR\/(\d+)/.test(ua)) {
      browserName = "Opera";
      browserVersion = ua.match(/OPR\/(\d+)/)?.[1] || "Unknown";
    } else if (/Edg\/(\d+)/.test(ua)) {
      browserName = "Microsoft Edge";
      browserVersion = ua.match(/Edg\/(\d+)/)?.[1] || "Unknown";
    } else if (/Chrome\/(\d+)/.test(ua)) {
      browserName = "Google Chrome";
      browserVersion = ua.match(/Chrome\/(\d+)/)?.[1] || "Unknown";
    } else if (/Safari\/(\d+)/.test(ua)) {
      browserName = "Safari";
      browserVersion = ua.match(/Version\/(\d+)/)?.[1] || ua.match(/Safari\/(\d+)/)?.[1] || "Unknown";
    } else if (/Firefox\/(\d+)/.test(ua)) {
      browserName = "Mozilla Firefox";
      browserVersion = ua.match(/Firefox\/(\d+)/)?.[1] || "Unknown";
    }

    return { browserName, browserVersion, osName, osVersion };
  }, [ua]);

  const copyVal = async (key: string, val: string) => {
    if (await safeCopyText(val)) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1200);
    }
  };

  const hasCoords = ipData?.lat != null && ipData?.lon != null && !Number.isNaN(ipData.lat) && !Number.isNaN(ipData.lon);

  const copyAll = async () => {
    const lines = [
      `=== IP & Location ===`,
      `IP: ${ipData?.ip || "N/A"}`,
      `Location: ${[ipData?.city, ipData?.region, ipData?.country].filter(Boolean).join(", ") || "N/A"}`,
      `ISP/Org: ${ipData?.org || "N/A"}`,
      `Timezone: ${ipData?.timezone || "N/A"}`,
      ``,
      `=== Browser & Client ===`,
      `Browser: ${parsedUa.browserName} v${parsedUa.browserVersion}`,
      `OS: ${parsedUa.osName} ${parsedUa.osVersion}`,
      `Language: ${navigator.language}`,
      `Logical Processors: ${navigator.hardwareConcurrency || "N/A"}`,
      `Device Memory: ${(navigator as any).deviceMemory ? `${(navigator as any).deviceMemory} GB` : "N/A"}`,
      `Screen Resolution: ${window.screen.width} x ${window.screen.height}`,
      `Viewport: ${viewport.w} x ${viewport.h}`,
      `User Agent: ${ua}`,
    ];
    await copyVal("all", lines.join("\n"));
  };

  const ipRows = [
    { label: t("toolDetails.basicInfo.ipAddress"), value: ipData?.ip || "N/A" },
    { label: t("toolDetails.basicInfo.location"), value: [ipData?.city, ipData?.region, ipData?.country].filter(Boolean).join(", ") || "N/A" },
    { label: t("toolDetails.basicInfo.ispOrg"), value: ipData?.org || "N/A" },
    { label: t("toolDetails.basicInfo.asn"), value: ipData?.asn || "N/A" },
    { label: t("toolDetails.basicInfo.postalCode"), value: ipData?.postal || "N/A" },
    { label: t("toolDetails.basicInfo.coordinates"), value: hasCoords ? `${ipData.lat}, ${ipData.lon}` : "N/A" },
    { label: t("toolDetails.basicInfo.timezone"), value: ipData?.timezone || "N/A" },
  ];

  const browserRows = [
    { label: "Browser Name", value: parsedUa.browserName },
    { label: "Browser Version", value: parsedUa.browserVersion },
    { label: "Operating System", value: `${parsedUa.osName} ${parsedUa.osVersion}` },
    { label: "Primary Language", value: navigator.language },
    { label: "Languages Allowed", value: navigator.languages.join(", ") },
    { label: "Cookies Enabled", value: navigator.cookieEnabled ? "Yes" : "No" },
    { label: t("toolDetails.basicInfo.connectionStatus"), value: isOnline ? t("toolDetails.basicInfo.online") : t("toolDetails.basicInfo.offline") },
  ];

  const deviceRows = [
    { label: "Screen Resolution", value: `${window.screen.width} x ${window.screen.height}` },
    { label: "Viewport Size", value: `${viewport.w} x ${viewport.h}` },
    { label: "Device Pixel Ratio", value: `${window.devicePixelRatio}x` },
    { label: "CPU Cores", value: navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : "N/A" },
    { label: "Device Memory", value: (navigator as any).deviceMemory ? `${(navigator as any).deviceMemory} GB` : "N/A" },
    { label: t("toolDetails.basicInfo.batteryMetrics"), value: battery ? `${battery.level}% ${battery.charging ? "(Charging)" : "(Discharging)"}` : "N/A" },
    { label: "PDF Support", value: navigator.pdfViewerEnabled ? "Yes" : "No" },
  ];

  return (
    <div className="stacked-tool basic-info-tool">
      <div className="quick-actions-bar">
        <button type="button" className="primary-action flush" onClick={fetchIp} disabled={loading}>
          <RefreshCw size={16} className={loading ? "spin" : ""} style={{ marginRight: 6 }} />
          {loading ? t("toolDetails.basicInfo.refreshing") : t("toolDetails.basicInfo.refreshIp")}
        </button>
        <button type="button" className="icon-button" onClick={copyAll} title={t("toolDetails.basicInfo.copyAll")} style={{ height: 42, width: 42, borderRadius: 8 }}>
          {copiedKey === "all" ? <Check size={18} /> : <Clipboard size={18} />}
        </button>
      </div>

      <div className="basic-info-hero-grid">
        <div className="info-hero-card">
          <Globe className="card-icon" />
          <span>{t("toolDetails.basicInfo.myIpAddress")}</span>
          <strong>{loading ? t("common.loading") : error ? "N/A" : ipData?.ip || "N/A"}</strong>
          <p>{loading ? "..." : error ? t("common.error") : ipData?.org || "Local network"}</p>
        </div>
        <div className="info-hero-card">
          <Monitor className="card-icon" />
          <span>{t("toolDetails.basicInfo.browserAndOs")}</span>
          <strong>{parsedUa.browserName}</strong>
          <p>{parsedUa.osName} {parsedUa.osVersion}</p>
        </div>
        <div className="info-hero-card">
          <Cpu className="card-icon" />
          <span>{t("toolDetails.basicInfo.screenAndViewport")}</span>
          <strong>{window.screen.width} x {window.screen.height}</strong>
          <p>Viewport: {viewport.w} x {viewport.h}</p>
        </div>
        <div className="info-hero-card">
          <Wifi className="card-icon" />
          <span>{t("toolDetails.basicInfo.connectionStatus")}</span>
          <strong>{isOnline ? t("toolDetails.basicInfo.online") : t("toolDetails.basicInfo.offline")}</strong>
          <p>{t("toolDetails.basicInfo.timezone")}: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      {geoBlocked && (
        <div className="notice" style={{ marginTop: 0, marginBottom: 16 }}>
          <strong>{t("toolDetails.ipLookup.geoBlockedNoticeTitle")}</strong>
          <p>{t("toolDetails.ipLookup.geoBlockedNoticeDesc")}</p>
        </div>
      )}

      <div className="tool-grid two">
        <div className="options-panel">
          <div className="info-card-header">
            <div className="info-card-title">
              <Globe size={18} />
              <span>{t("toolDetails.basicInfo.geolocationTitle")}</span>
            </div>
          </div>
          <div className="info-list">
            {ipRows.map((row) => (
              <div className="info-row" key={row.label}>
                <div className="label">{row.label}</div>
                <div className="value" title={row.value}>{row.value}</div>
                <div className="row-action">
                  <button type="button" className="icon-button" onClick={() => copyVal(row.label, row.value)} disabled={row.value === "N/A"} title={t("common.copy")}>
                    {copiedKey === row.label ? <Check size={14} /> : <Clipboard size={14} />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="options-panel">
          <div className="info-card-header">
            <div className="info-card-title">
              <Monitor size={18} />
              <span>{t("toolDetails.basicInfo.browserMetrics")}</span>
            </div>
          </div>
          <div className="info-list">
            {browserRows.map((row) => (
              <div className="info-row" key={row.label}>
                <div className="label">{row.label}</div>
                <div className="value" title={row.value}>{row.value}</div>
                <div className="row-action">
                  <button type="button" className="icon-button" onClick={() => copyVal(row.label, row.value)} disabled={row.value === "N/A"} title={t("common.copy")}>
                    {copiedKey === row.label ? <Check size={14} /> : <Clipboard size={14} />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="tool-grid two">
        <div className="options-panel">
          <div className="info-card-header">
            <div className="info-card-title">
              <Cpu size={18} />
              <span>{t("toolDetails.basicInfo.deviceMetrics")}</span>
            </div>
          </div>
          <div className="info-list">
            {deviceRows.map((row) => (
              <div className="info-row" key={row.label}>
                <div className="label">{row.label}</div>
                <div className="value" title={row.value}>{row.value}</div>
                <div className="row-action">
                  <button type="button" className="icon-button" onClick={() => copyVal(row.label, row.value)} disabled={row.value === "N/A"} title={t("common.copy")}>
                    {copiedKey === row.label ? <Check size={14} /> : <Clipboard size={14} />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="options-panel">
          <div className="info-card-header">
            <div className="info-card-title">
              <Monitor size={18} />
              <span>{t("toolDetails.basicInfo.rawUserAgent")}</span>
            </div>
          </div>
          <div className="ua-container">
            <div className="ua-box">{ua}</div>
            <button type="button" className="primary-action" onClick={() => copyVal("ua", ua)}>
              <Clipboard size={16} style={{ marginRight: 6 }} />
              {copiedKey === "ua" ? t("common.copied") : t("toolDetails.basicInfo.copyUserAgent")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * IP Geolocation Lookup (Fixed fallback, encoding, and 0-coord handling)
 * ========================================================================= */

export function IpLookupTool() {
  const { t } = useI18n();
  const [ipInput, setIpInput] = useToolInput("ip-lookup", "");
  const [ipData, setIpData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [geoBlocked, setGeoBlocked] = useState(false);

  const performLookup = async (targetIp: string) => {
    const trimmed = targetIp.trim();
    if (trimmed && !/^([0-9a-fA-F:.]+)$/.test(trimmed)) {
      setError("Enter a valid IPv4 or IPv6 address.");
      setIpData(null);
      return;
    }

    setLoading(true);
    setError(null);
    setIpData(null);
    setGeoBlocked(false);
    const encoded = encodeURIComponent(trimmed);

    try {
      const url = trimmed ? `https://ipapi.co/${encoded}/json/` : "https://ipapi.co/json/";
      const res = await fetch(url);
      if (!res.ok) throw new Error("ipapi failed");
      const data = await res.json();
      if (data.error) throw new Error(data.reason || "ipapi error");
      setIpData({
        ip: data.ip,
        city: data.city,
        region: data.region,
        country: data.country_name,
        countryCode: data.country_code,
        postal: data.postal,
        lat: data.latitude,
        lon: data.longitude,
        timezone: data.timezone,
        org: data.org,
        asn: data.asn,
      });
    } catch {
      try {
        const url = trimmed ? `https://ipinfo.io/${encoded}/json` : "https://ipinfo.io/json";
        const res = await fetch(url);
        if (!res.ok) throw new Error("ipinfo failed");
        const data = await res.json();
        const [lat, lon] = (data.loc || "").split(",");
        setIpData({
          ip: data.ip,
          city: data.city,
          region: data.region,
          country: data.country,
          postal: data.postal,
          lat: lat !== undefined && lat !== "" ? parseFloat(lat) : undefined,
          lon: lon !== undefined && lon !== "" ? parseFloat(lon) : undefined,
          timezone: data.timezone,
          org: data.org,
        });
      } catch {
        // Only fall back to api.ipify.org when looking up the user's OWN IP (trimmed === "")
        if (!trimmed) {
          try {
            const ipifyRes = await fetch("https://api.ipify.org?format=json");
            if (ipifyRes.ok) {
              const ipifyData = await ipifyRes.json();
              setIpData({ ip: ipifyData.ip, city: "N/A", region: "N/A", country: "N/A", org: "N/A" });
              setGeoBlocked(true);
              return;
            }
          } catch {
            // ignore
          }
        }
        setError(
          trimmed
            ? "Failed to fetch info for this IP. Check the IP format or internet connection."
            : "Failed to fetch Geolocation details. Adblockers or privacy shields may be blocking the geolocation APIs (ipapi.co / ipinfo.io)."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    performLookup(ipInput);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(ipInput);
  };

  const copyVal = async (key: string, val: string) => {
    if (await safeCopyText(val)) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1200);
    }
  };

  const hasCoords = ipData?.lat != null && ipData?.lon != null && !Number.isNaN(ipData.lat) && !Number.isNaN(ipData.lon);

  const copyAll = async () => {
    if (!ipData) return;
    const lines = [
      `=== IP Geolocation ===`,
      `IP: ${ipData.ip || "N/A"}`,
      `Location: ${[ipData.city, ipData.region, ipData.country].filter(Boolean).join(", ") || "N/A"}`,
      `ISP/Org: ${ipData.org || "N/A"}`,
      `ASN: ${ipData.asn || "N/A"}`,
      `Postal Code: ${ipData.postal || "N/A"}`,
      `Coordinates: ${hasCoords ? `${ipData.lat}, ${ipData.lon}` : "N/A"}`,
      `Timezone: ${ipData.timezone || "N/A"}`,
    ];
    await copyVal("all", lines.join("\n"));
  };

  const ipRows = ipData
    ? [
        { label: t("toolDetails.basicInfo.ipAddress"), value: ipData.ip || "N/A" },
        { label: t("toolDetails.basicInfo.location"), value: [ipData.city, ipData.region, ipData.country].filter(Boolean).join(", ") || "N/A" },
        { label: t("toolDetails.basicInfo.ispOrg"), value: ipData.org || "N/A" },
        { label: t("toolDetails.basicInfo.asn"), value: ipData.asn || "N/A" },
        { label: t("toolDetails.basicInfo.postalCode"), value: ipData.postal || "N/A" },
        { label: t("toolDetails.basicInfo.coordinates"), value: hasCoords ? `${ipData.lat}, ${ipData.lon}` : "N/A" },
        { label: t("toolDetails.basicInfo.timezone"), value: ipData.timezone || "N/A" },
      ]
    : [];

  return (
    <div className="stacked-tool ip-lookup-tool">
      <div className="controls-panel horizontal">
        <form onSubmit={handleSubmit} style={{ display: "flex", gap: 12, width: "100%", alignItems: "flex-end" }}>
          <label className="field wide-field" style={{ margin: 0 }}>
            <span>{t("toolDetails.ipLookup.ipInputLabel")}</span>
            <input
              value={ipInput}
              onChange={(e) => setIpInput(e.target.value)}
              placeholder={t("toolDetails.ipLookup.ipPlaceholder")}
            />
          </label>
          <button type="submit" className="primary-action flush" disabled={loading} style={{ height: 44, margin: 0 }}>
            {loading ? t("toolDetails.ipLookup.searching") : t("toolDetails.ipLookup.lookupButton")}
          </button>
          {ipData && (
            <button type="button" className="icon-button" onClick={copyAll} title={t("toolDetails.basicInfo.copyAll")} style={{ height: 44, width: 44, borderRadius: 8 }}>
              {copiedKey === "all" ? <Check size={18} /> : <Clipboard size={18} />}
            </button>
          )}
        </form>
      </div>

      {error && <div className="error">{error}</div>}

      {geoBlocked && (
        <div className="notice" style={{ marginTop: 0, marginBottom: 16 }}>
          <strong>{t("toolDetails.ipLookup.geoBlockedNoticeTitle")}</strong>
          <p>{t("toolDetails.ipLookup.geoBlockedNoticeDesc")}</p>
        </div>
      )}

      {ipData && (
        <div className="tool-grid two">
          <div className="options-panel" style={{ height: "100%" }}>
            <div className="info-card-header">
              <div className="info-card-title">
                <Globe size={18} />
                <span>{t("toolDetails.basicInfo.geolocationTitle")}</span>
              </div>
            </div>
            <div className="info-list">
              {ipRows.map((row) => (
                <div className="info-row" key={row.label}>
                  <div className="label">{row.label}</div>
                  <div className="value" title={row.value}>{row.value}</div>
                  <div className="row-action">
                    <button type="button" className="icon-button" onClick={() => copyVal(row.label, row.value)} disabled={row.value === "N/A"} title={t("common.copy")}>
                      {copiedKey === row.label ? <Check size={14} /> : <Clipboard size={14} />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="options-panel" style={{ height: "100%" }}>
            <div className="info-card-header">
              <div className="info-card-title">
                <MapPin size={18} />
                <span>{t("toolDetails.basicInfo.visualMapTitle")}</span>
              </div>
            </div>
            {hasCoords ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 16, height: "100%", justifyContent: "center", alignItems: "center", padding: "20px 0" }}>
                <div style={{ fontSize: "0.9rem", color: "var(--muted)", textAlign: "center" }}>
                  {t("toolDetails.basicInfo.coordinates")}: <strong>{ipData.lat}, {ipData.lon}</strong>
                </div>
                <a
                  href={`https://www.google.com/maps?q=${ipData.lat},${ipData.lon}`}
                  target="_blank"
                  rel="noreferrer"
                  className="primary-action"
                  style={{ marginTop: 0 }}
                >
                  <MapPin size={16} style={{ marginRight: 6 }} />
                  {t("toolDetails.basicInfo.openGoogleMaps")}
                </a>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${ipData.lat}&mlon=${ipData.lon}#map=14/${ipData.lat}/${ipData.lon}`}
                  target="_blank"
                  rel="noreferrer"
                  className="primary-action"
                  style={{ marginTop: 0, background: "var(--surface-code)", border: "1px solid var(--border)", color: "var(--text)" }}
                >
                  {t("toolDetails.basicInfo.openOsm")}
                </a>
              </div>
            ) : (
              <div style={{ padding: 24, textAlign: "center", color: "var(--muted)" }}>
                {t("toolDetails.basicInfo.noCoordinates")}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
 * URL Parser & Interactive Builder
 * ========================================================================= */

const URL_SAMPLE = "https://user:pass@example.com:443/docs?q=dev&lang=en#top";

export function UrlParserBuilderTool() {
  const { t } = useI18n();
  const [urlInput, setUrlInput] = useToolInput("url-parser-builder", URL_SAMPLE);

  const parsedParts = useMemo(() => parseUrlParts(urlInput), [urlInput]);
  const parsedJson = useMemo(() => parseUrl(urlInput), [urlInput]);

  const updateParts = (updater: (current: ParsedUrlData) => ParsedUrlData) => {
    const base: ParsedUrlData = parsedParts.ok
      ? parsedParts.value
      : { protocol: "https:", username: "", password: "", hostname: "example.com", port: "", pathname: "/", hash: "", params: [] };
    const next = updater(base);
    const built = buildUrlFromParts(next);
    if (built.ok) setUrlInput(built.value);
  };

  return (
    <div className="stacked-tool">
      <div className="controls-panel">
        <label className="field">
          <div className="field-header">
            <span>{t("toolDetails.urlBuilder.fullUrl")}</span>
            <CopyButton value={urlInput} />
          </div>
          <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="https://example.com/path?a=1" />
        </label>
      </div>

      <div className="tool-grid two">
        <div className="options-block">
          <div className="field-header">
            <span>URL Builder</span>
          </div>
          <div className="options-container">
            {parsedParts.ok ? (
              <>
                <div className="options-row">
                  <label className="field" style={{ flex: "0 1 130px" }}>
                    <span>{t("toolDetails.urlBuilder.protocol")}</span>
                    <input
                      value={parsedParts.value.protocol}
                      onChange={(e) => updateParts((p) => ({ ...p, protocol: e.target.value }))}
                    />
                  </label>
                  <label className="field wide-field">
                    <span>{t("toolDetails.urlBuilder.hostname")}</span>
                    <input
                      value={parsedParts.value.hostname}
                      onChange={(e) => updateParts((p) => ({ ...p, hostname: e.target.value }))}
                    />
                  </label>
                  <label className="field" style={{ flex: "0 1 110px" }}>
                    <span>{t("toolDetails.urlBuilder.port")}</span>
                    <input
                      value={parsedParts.value.port}
                      onChange={(e) => updateParts((p) => ({ ...p, port: e.target.value }))}
                      placeholder="443"
                    />
                  </label>
                </div>

                <div className="options-row">
                  <label className="field">
                    <span>{t("toolDetails.urlBuilder.pathname")}</span>
                    <input
                      value={parsedParts.value.pathname}
                      onChange={(e) => updateParts((p) => ({ ...p, pathname: e.target.value }))}
                    />
                  </label>
                  <label className="field">
                    <span>{t("toolDetails.urlBuilder.hash")}</span>
                    <input
                      value={parsedParts.value.hash}
                      onChange={(e) => updateParts((p) => ({ ...p, hash: e.target.value }))}
                    />
                  </label>
                </div>

                <div className="options-row">
                  <label className="field">
                    <span>{t("toolDetails.urlBuilder.username")}</span>
                    <input
                      value={parsedParts.value.username}
                      onChange={(e) => updateParts((p) => ({ ...p, username: e.target.value }))}
                    />
                  </label>
                  <label className="field">
                    <span>{t("toolDetails.urlBuilder.password")}</span>
                    <input
                      value={parsedParts.value.password}
                      onChange={(e) => updateParts((p) => ({ ...p, password: e.target.value }))}
                    />
                  </label>
                </div>

                <div className="field">
                  <span>{t("toolDetails.urlBuilder.queryParams")}</span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {parsedParts.value.params.map((param, idx) => (
                      <div key={idx} style={{ display: "flex", gap: 8 }}>
                        <input
                          style={{ flex: 1 }}
                          value={param.key}
                          placeholder="Key"
                          onChange={(e) =>
                            updateParts((p) => ({
                              ...p,
                              params: p.params.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)),
                            }))
                          }
                        />
                        <input
                          style={{ flex: 2 }}
                          value={param.value}
                          placeholder="Value"
                          onChange={(e) =>
                            updateParts((p) => ({
                              ...p,
                              params: p.params.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="secondary-action"
                          style={{ padding: "0 12px" }}
                          onClick={() =>
                            updateParts((p) => ({
                              ...p,
                              params: p.params.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="secondary-action"
                      style={{ alignSelf: "flex-start" }}
                      onClick={() =>
                        updateParts((p) => ({
                          ...p,
                          params: [...p.params, { key: "param", value: "" }],
                        }))
                      }
                    >
                      <Plus size={15} /> {t("toolDetails.urlBuilder.addParam")}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="error compact-error">{parsedParts.error}</div>
            )}
          </div>
        </div>

        <Output label={t("toolDetails.urlBuilder.parsedJson")} result={parsedJson} />
      </div>
    </div>
  );
}

/* =========================================================================
 * CIDR / IPv4 Subnet Calculator
 * ========================================================================= */

export function CidrCalculatorTool() {
  const { t } = useI18n();
  const [input, setInput] = useToolInput("cidr-calculator", "192.168.1.42/24");
  const result = useMemo(() => calculateCidr(input), [input]);

  const presets = ["10.0.0.0/8", "172.16.0.0/12", "192.168.1.0/24", "192.168.1.10/28", "10.20.30.40/30", "198.51.100.1/32"];

  const summaryText = result.ok
    ? JSON.stringify(
        {
          cidr: result.value.input,
          networkAddress: result.value.networkAddress,
          broadcastAddress: result.value.broadcastAddress,
          subnetMask: result.value.subnetMask,
          wildcardMask: result.value.wildcardMask,
          usableRange: `${result.value.firstUsable} - ${result.value.lastUsable}`,
          totalAddresses: result.value.totalAddresses,
          usableHosts: result.value.usableHosts,
          ipClass: result.value.ipClass,
          scope: result.value.scope,
        },
        null,
        2
      )
    : "";

  const binaryText = result.ok
    ? `IP:   ${result.value.binaryIp}\nMask: ${result.value.binaryMask}\nBits: /${result.value.prefix} network, ${32 - result.value.prefix} host`
    : "";

  return (
    <div className="stacked-tool">
      <div className="controls-panel">
        <div className="options-row">
          <label className="field wide-field">
            <span>{t("toolDetails.cidr.cidrInput")}</span>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="192.168.1.0/24" />
          </label>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {presets.map((preset) => (
            <button key={preset} type="button" className="secondary-action" onClick={() => setInput(preset)}>
              {preset}
            </button>
          ))}
        </div>
      </div>

      <div className="tool-grid two">
        <Output label={t("toolDetails.cidr.networkInfo")} result={result.ok ? { ok: true, value: summaryText } : result} />
        <Output label={t("toolDetails.cidr.binaryView")} result={result.ok ? { ok: true, value: binaryText } : result} showChain={false} />
      </div>
    </div>
  );
}

/* =========================================================================
 * HTTP Request Builder (cURL Importer + 7 Targets + Fixed Custom Headers)
 * ========================================================================= */

export function HttpRequestTool() {
  const { t } = useI18n();
  const [curlDraft, setCurlDraft] = useToolInput("cli-builder", "");
  const [curlError, setCurlError] = useState<string | null>(null);
  const [outputTab, setOutputTab] = useState<"curl" | "wget" | "requests" | "fetch" | "axios" | "httpie" | "go">("curl");
  const [httpRequest, setHttpRequest] = useState<HttpRequestState>({
    method: "GET",
    url: "https://api.example.com/users",
    headers: [{ id: "h-1", name: "Accept", value: "application/json" }],
    body: "",
    auth: "",
    timeout: "30",
    output: "",
    follow: true,
    insecure: false,
    compressed: true,
  });

  // Auto-parse if transferred from Smart Paste & Detect with a cURL command
  useEffect(() => {
    if (curlDraft.trim().toLowerCase().startsWith("curl ")) {
      const parsed = parseCurlCommand(curlDraft);
      if (parsed.ok) {
        setHttpRequest(parsed.value);
        setCurlError(null);
      }
    }
  }, [curlDraft]);

  const handleParseCurl = () => {
    const parsed = parseCurlCommand(curlDraft);
    if (parsed.ok) {
      setHttpRequest(parsed.value);
      setCurlError(null);
    } else {
      setCurlError(parsed.error);
    }
  };

  const httpCommands = useMemo(() => buildHttpCommands(httpRequest), [httpRequest]);

  return (
    <div className="stacked-tool cli-builder">
      <div className="controls-panel">
        <div className="options-row">
          <label className="field wide-field">
            <span>{t("toolDetails.http.importCurl")}</span>
            <input
              value={curlDraft}
              onChange={(e) => {
                setCurlDraft(e.target.value);
                setCurlError(null);
              }}
              placeholder={t("toolDetails.http.importCurlPlaceholder")}
            />
          </label>
          <button type="button" className="primary-action flush" onClick={handleParseCurl} disabled={!curlDraft.trim()}>
            {t("toolDetails.http.applyCurl")}
          </button>
        </div>
        {curlError && <div className="error compact-error">{curlError}</div>}
      </div>

      <div className="tool-grid two">
        <div className="options-block">
          <div className="field-header">
            <span>HTTP Request</span>
          </div>
          <div className="options-container cli-options-container">
            <div className="options-row">
              <label className="field">
                <span>{t("toolDetails.http.method")}</span>
                <Select
                  className="ant-control"
                  size="large"
                  value={httpRequest.method}
                  onChange={(method) => setHttpRequest((prev) => ({ ...prev, method }))}
                  options={["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map((method) => ({
                    value: method,
                    label: method,
                  }))}
                />
              </label>
              <label className="field wide-field">
                <span>{t("toolDetails.http.url")}</span>
                <input
                  value={httpRequest.url}
                  onChange={(event) => setHttpRequest((prev) => ({ ...prev, url: event.target.value }))}
                />
              </label>
            </div>

            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <span>{t("toolDetails.http.headers")}</span>
              <div className="header-rows" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {httpRequest.headers.map((header, index) => (
                  <div key={header.id} className="header-row" style={{ display: "flex", gap: "8px" }}>
                    <AutoComplete
                      className="ant-control"
                      style={{ flex: 1 }}
                      value={header.name}
                      options={COMMON_HTTP_HEADERS}
                      filterOption={(inputVal, option) =>
                        String(option?.value).toLowerCase().includes(inputVal.toLowerCase())
                      }
                      placeholder="Header name (e.g. X-API-Key)"
                      onChange={(value) =>
                        setHttpRequest((prev) => ({
                          ...prev,
                          headers: prev.headers.map((h, i) => (i === index ? { ...h, name: value } : h)),
                        }))
                      }
                    />
                    <input
                      style={{ flex: 2 }}
                      value={header.value}
                      onChange={(event) =>
                        setHttpRequest((prev) => ({
                          ...prev,
                          headers: prev.headers.map((h, i) => (i === index ? { ...h, value: event.target.value } : h)),
                        }))
                      }
                      placeholder="Value (e.g. Bearer <token>)"
                    />
                    <button
                      type="button"
                      className="secondary-action"
                      style={{ padding: "0 12px" }}
                      onClick={() =>
                        setHttpRequest((prev) => ({
                          ...prev,
                          headers: prev.headers.filter((_, i) => i !== index),
                        }))
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="secondary-action"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() =>
                    setHttpRequest((prev) => ({
                      ...prev,
                      headers: [...prev.headers, { id: `h-${Date.now()}-${Math.random()}`, name: "", value: "" }],
                    }))
                  }
                >
                  <Plus size={16} /> {t("toolDetails.http.addHeader")}
                </button>
              </div>
            </div>

            <label className="field">
              <span>{t("toolDetails.http.body")}</span>
              <textarea
                className="compact-textarea"
                value={httpRequest.body}
                onChange={(event) => setHttpRequest((prev) => ({ ...prev, body: event.target.value }))}
                placeholder='{"name":"DevUtils"}'
                spellCheck={false}
              />
            </label>

            <div className="options-row">
              <label className="field">
                <span>{t("toolDetails.http.basicAuth")}</span>
                <input
                  value={httpRequest.auth}
                  onChange={(event) => setHttpRequest((prev) => ({ ...prev, auth: event.target.value }))}
                  placeholder="user:password"
                />
              </label>
              <label className="field">
                <span>{t("toolDetails.http.timeout")}</span>
                <input
                  value={httpRequest.timeout}
                  onChange={(event) => setHttpRequest((prev) => ({ ...prev, timeout: event.target.value }))}
                  placeholder="30"
                />
              </label>
              <label className="field">
                <span>{t("toolDetails.http.outputFile")}</span>
                <input
                  value={httpRequest.output}
                  onChange={(event) => setHttpRequest((prev) => ({ ...prev, output: event.target.value }))}
                  placeholder="response.json"
                />
              </label>
            </div>

            <div className="checkbox-group">
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={httpRequest.follow}
                  onChange={(event) => setHttpRequest((prev) => ({ ...prev, follow: event.target.checked }))}
                />
                <span>{t("toolDetails.http.followRedirects")}</span>
              </label>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={httpRequest.insecure}
                  onChange={(event) => setHttpRequest((prev) => ({ ...prev, insecure: event.target.checked }))}
                />
                <span>{t("toolDetails.http.skipTls")}</span>
              </label>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={httpRequest.compressed}
                  onChange={(event) => setHttpRequest((prev) => ({ ...prev, compressed: event.target.checked }))}
                />
                <span>{t("toolDetails.http.compressed")}</span>
              </label>
            </div>
          </div>
        </div>

        <div className="preview-stack">
          <Segmented
            className="ant-control"
            block
            value={outputTab}
            onChange={(val) => setOutputTab(val as typeof outputTab)}
            options={[
              { value: "curl", label: "cURL" },
              { value: "wget", label: "Wget" },
              { value: "requests", label: "Python" },
              { value: "fetch", label: "Fetch" },
              { value: "axios", label: "Axios" },
              { value: "httpie", label: "HTTPie" },
              { value: "go", label: "Go" },
            ]}
          />
          <Output label={outputTab.toUpperCase()} result={{ ok: true, value: httpCommands[outputTab] }} />
        </div>
      </div>
    </div>
  );
}
