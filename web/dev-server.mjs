import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FACE_DIR = path.join(__dirname, "face");
const DATA_DIR = path.resolve(__dirname, "..", "data");
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function readJsonLines(filename, limit = 50) {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) return [];
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/).filter(Boolean);
  return lines
    .slice(-limit)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

const sseClients = new Set();

function broadcastLatest() {
  if (sseClients.size === 0) return;
  const latest = readJsonLines("metrics.jsonl", 1)[0];
  if (!latest) return;
  const payload = `data: ${JSON.stringify(latest)}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

setInterval(broadcastLatest, 5000);

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/v1/config") {
    return sendJson(res, 200, { wakeWordPlaceholder: process.env.SYSPET_WAKE_WORD || "Ram-Sys", pollIntervalMs: 5000 });
  }
  if (url.pathname === "/api/v1/metrics") {
    const windowParam = url.searchParams.get("window");
    if (windowParam === "1h") {
      const cutoff = Date.now() - 60 * 60 * 1000;
      const all = readJsonLines("metrics.jsonl", 720);
      const lastHour = all.filter((r) => Date.parse(r.timestamp) >= cutoff);
      return sendJson(res, 200, lastHour);
    }
    const limit = Number(url.searchParams.get("limit") || 30);
    return sendJson(res, 200, readJsonLines("metrics.jsonl", limit));
  }
  if (url.pathname === "/api/v1/alerts") {
    const limit = Number(url.searchParams.get("limit") || 20);
    return sendJson(res, 200, readJsonLines("alerts.jsonl", limit));
  }
  if (url.pathname === "/api/v1/predictions") {
    const limit = Number(url.searchParams.get("limit") || 5);
    return sendJson(res, 200, readJsonLines("predictions.jsonl", limit));
  }
  if (url.pathname === "/api/v1/security-events") {
    const limit = Number(url.searchParams.get("limit") || 10);
    return sendJson(res, 200, readJsonLines("security-events.jsonl", limit));
  }
  if (url.pathname === "/api/v1/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });
    res.write(": connected\n\n");
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  // Static file serving from web/face/
  const relPath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
  const safePath = path.normalize(path.join(FACE_DIR, relPath));
  if (!safePath.startsWith(FACE_DIR) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    res.writeHead(404);
    return res.end("Not found");
  }

  const ext = path.extname(safePath);
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  fs.createReadStream(safePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`SysPet FACE dev server running at http://localhost:${PORT}`);
});
