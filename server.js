const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const started = new Date().toISOString();
const messages = [];

function send(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type || "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>My Server</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px}</style>
</head><body><h1>Server is running</h1>
<p><a href="/proxy">Open the proxy page</a></p>
<p>API routes: <code>GET /api/status</code>, <code>GET /api/echo?text=hi</code>,
<code>GET /api/messages</code>, <code>POST /api/messages</code></p></body></html>`;

http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "OPTIONS") return send(res, 204, "");

  if (url.pathname === "/") return send(res, 200, page, "text/html");
  if (url.pathname === "/proxy") {
    return fs.readFile(path.join(__dirname, "proxy.html"), "utf8", (err, html) =>
      err ? send(res, 500, { error: "proxy.html missing" }) : send(res, 200, html, "text/html"));
  }
  if (url.pathname === "/healthz") return send(res, 200, { ok: true });
  if (url.pathname === "/api/status") {
    return send(res, 200, { ok: true, started, uptimeSeconds: Math.round(process.uptime()), time: new Date().toISOString() });
  }
  if (url.pathname === "/api/echo") {
    return send(res, 200, { youSent: url.searchParams.get("text") || "" });
  }
  if (url.pathname === "/api/messages" && req.method === "GET") {
    return send(res, 200, messages);
  }
  if (url.pathname === "/api/messages" && req.method === "POST") {
    let data = "";
    req.on("data", c => { data += c; if (data.length > 10000) req.destroy(); });
    req.on("end", () => {
      try {
        const text = String(JSON.parse(data).text || "").slice(0, 500);
        if (!text) return send(res, 400, { error: "text is required" });
        const msg = { id: messages.length + 1, text, time: new Date().toISOString() };
        messages.push(msg);
        if (messages.length > 100) messages.shift();
        send(res, 201, msg);
      } catch (e) {
        send(res, 400, { error: "send JSON like {\"text\":\"hello\"}" });
      }
    });
    return;
  }
  send(res, 404, { error: "not found" });
}).listen(PORT, "0.0.0.0", () => console.log("Listening on " + PORT));
