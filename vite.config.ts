import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tls from "node:tls";
import dns from "node:dns/promises";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("::ffff:")) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    if (/^(fc|fd|fe[89ab]|ff)/i.test(lower)) return true; // ULA, link-local, multicast
    return false;
  }
  return true;
}

function certificatePem(raw: Buffer) {
  const body = raw.toString("base64").match(/.{1,64}/g)?.join("\n") ?? "";
  return `-----BEGIN CERTIFICATE-----\n${body}\n-----END CERTIFICATE-----`;
}

function parseCertificateTarget(value: string, fallbackPort: number) {
  const input = value.trim();
  if (!input) throw new Error("Enter a hostname or URL.");

  const url = input.includes("://") ? new URL(input) : new URL(`https://${input}`);
  if (!url.hostname) throw new Error("Enter a valid hostname or URL.");

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (hostname.toLowerCase() === "localhost" || hostname.toLowerCase().endsWith(".local")) {
    throw new Error("Private or local hostnames are not permitted.");
  }

  const port = Number(url.port || fallbackPort || 443);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Port must be between 1 and 65535.");
  }

  return { host: hostname, port };
}

async function resolvePublicAddress(host: string): Promise<string> {
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Private, loopback, or reserved IP addresses are not permitted.");
    }
    return host;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) throw new Error("Unable to resolve hostname.");
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error("Target resolves to a private or reserved IP address.");
    }
  }
  return records[0].address;
}

async function getCertificateChain(host: string, port: number) {
  const address = await resolvePublicAddress(host);

  return new Promise<string[]>((resolve, reject) => {
    const socket = tls.connect({
      host: address,
      port,
      servername: net.isIP(host) ? undefined : host,
      rejectUnauthorized: false,
      timeout: 10_000,
    });

    socket.once("secureConnect", () => {
      try {
        const certificates: string[] = [];
        const seen = new Set<string>();
        let current = socket.getPeerCertificate(true);

        while (current?.raw && !seen.has(current.fingerprint256)) {
          seen.add(current.fingerprint256);
          certificates.push(certificatePem(current.raw));
          if (!current.issuerCertificate || current.issuerCertificate === current) break;
          current = current.issuerCertificate;
        }

        socket.end();
        resolve(certificates);
      } catch (error) {
        socket.destroy();
        reject(error);
      }
    });

    socket.once("timeout", () => {
      socket.destroy(new Error("Timed out while connecting to the TLS server."));
    });

    socket.once("error", reject);
  });
}

const certificateApiMiddleware = async (req: any, res: any) => {
  try {
    const requestUrl = new URL(req.url ?? "", "http://localhost");
    const target = requestUrl.searchParams.get("target") ?? "";
    const fallbackPort = Number(requestUrl.searchParams.get("port") || 443);
    const { host, port } = parseCertificateTarget(target, fallbackPort);
    const certificates = await getCertificateChain(host, port);

    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ host, port, certificates }));
  } catch (error) {
    res.statusCode = 400;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Unable to retrieve certificate." }));
  }
};

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "certificate-api",
      configureServer(server) {
        server.middlewares.use("/api/certificate", certificateApiMiddleware);
      },
      configurePreviewServer(server) {
        server.middlewares.use("/api/certificate", certificateApiMiddleware);
      },
    },
    {
      name: "cheatsheet-indexer",
      buildStart() {
        const cheatsheetsDir = path.resolve(process.cwd(), "public/cheatsheets");
        if (!fs.existsSync(cheatsheetsDir)) return;

        const readFiles = (dir: string) => {
          const fullPath = path.join(cheatsheetsDir, dir);
          if (!fs.existsSync(fullPath)) return [];
          return fs.readdirSync(fullPath)
            .filter((f) => f.endsWith(".md"))
            .map((f) => f.replace(".md", ""));
        };

        const readDescriptions = (dirs: string[]) => {
          const map: Record<string, string> = {};
          for (const dir of dirs) {
            const fullPath = path.join(cheatsheetsDir, dir);
            if (!fs.existsSync(fullPath)) continue;
            for (const file of fs.readdirSync(fullPath)) {
              if (!file.endsWith(".md")) continue;
              const cmd = file.replace(".md", "");
              try {
                const raw = fs.readFileSync(path.join(fullPath, file), "utf-8");
                const descLine = raw
                  .split(/\r?\n/)
                  .find((line) => line.startsWith(">") && !line.includes("More information:"));
                if (descLine) {
                  map[cmd] = descLine.replace(/^>\s*/, "").trim();
                }
              } catch {
                // ignore unreadable files
              }
            }
          }
          return map;
        };

        const commonFiles = readFiles("common");
        const linuxFiles = readFiles("linux");
        const macosFiles = readFiles("macos");

        const indexData = {
          linux: Array.from(new Set([...commonFiles, ...linuxFiles])).sort(),
          macos: Array.from(new Set([...commonFiles, ...macosFiles])).sort(),
          descriptions: readDescriptions(["common", "linux", "macos"]),
        };

        fs.writeFileSync(
          path.join(cheatsheetsDir, "index.json"),
          JSON.stringify(indexData)
        );
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          antd: ["antd", "dayjs"],
          formatters: ["js-yaml", "json5", "sql-formatter", "cronstrue"],
          media: ["qrcode", "jsqr", "node-forge"],
          icons: ["lucide-react"],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
  },
});
