import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptsDir, "..");
const defaultDistDir = resolve(repoRoot, "dist");

const MIME_TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".wasm", "application/wasm"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".svg", "image/svg+xml"],
  [".ico", "image/x-icon"],
  [".txt", "text/plain; charset=utf-8"],
]);

function parsePort(argv) {
  const index = argv.indexOf("--port");
  if (index !== -1 && argv[index + 1]) {
    const parsed = Number(argv[index + 1]);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535) return parsed;
    throw new Error(`Invalid --port value: ${argv[index + 1]}`);
  }
  const envPort = process.env.PORT ? Number(process.env.PORT) : 4173;
  return Number.isInteger(envPort) && envPort >= 0 && envPort <= 65535 ? envPort : 4173;
}

function sendText(res, status, message, extraHeaders = {}) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", ...extraHeaders });
  res.end(message);
}

function resolveSafePath(rootDir, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const relative = decoded.replace(/^\/+/, "");
  const normalized = normalize(relative);
  if (normalized.startsWith("..") || normalized === ".") {
    return relative === "" ? rootDir : normalized === "." ? rootDir : null;
  }
  const fullPath = resolve(rootDir, normalized);
  if (fullPath !== rootDir && !fullPath.startsWith(`${rootDir}${sep}`)) {
    return null;
  }
  return fullPath;
}

async function fileStat(path) {
  try {
    return await stat(path);
  } catch {
    return null;
  }
}

export function createPreviewServer(rootDir = defaultDistDir) {
  const resolvedRoot = resolve(rootDir);

  return createServer(async (req, res) => {
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD") {
      sendText(res, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
      return;
    }

    const rawUrl = req.url ?? "/";
    const queryIndex = rawUrl.indexOf("?");
    const pathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
    const search = queryIndex === -1 ? "" : rawUrl.slice(queryIndex);

    const targetPath = resolveSafePath(resolvedRoot, pathname);
    if (!targetPath) {
      sendText(res, 403, "Forbidden");
      return;
    }

    let info = await fileStat(targetPath);
    if (info?.isDirectory()) {
      if (!pathname.endsWith("/")) {
        const location = `${pathname}/${search}`;
        res.writeHead(301, { Location: location });
        res.end();
        return;
      }
      const indexPath = resolve(targetPath, "index.html");
      const indexInfo = await fileStat(indexPath);
      if (!indexInfo?.isFile()) {
        sendText(res, 404, "Not Found");
        return;
      }
      serveFile(req, res, indexPath, indexInfo.size);
      return;
    }

    if (!info?.isFile()) {
      sendText(res, 404, "Not Found");
      return;
    }

    serveFile(req, res, targetPath, info.size);
  });
}

function serveFile(req, res, filePath, size) {
  const contentType = MIME_TYPES.get(extname(filePath).toLowerCase()) ?? "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": size,
    "X-Content-Type-Options": "nosniff",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) sendText(res, 500, "Internal Server Error");
    else res.destroy();
  });
  stream.pipe(res);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = parsePort(process.argv.slice(2));
  const host = "127.0.0.1";
  const server = createPreviewServer(defaultDistDir);
  server.listen(port, host, () => {
    const address = server.address();
    const actualPort = typeof address === "object" && address ? address.port : port;
    console.log(`Preview server running at http://${host}:${actualPort}/`);
    console.log(`Space War route: http://${host}:${actualPort}/space-war/`);
  });
}
