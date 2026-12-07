const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function send(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type || "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

function clean(s) {
  return s.replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ").trim();
}

function realUrl(href) {
  href = href.replace(/&amp;/g, "&");
  if (href.startsWith("//")) href = "https:" + href;
  try {
    const u = new URL(href, "https://duckduckgo.com");
    const target = u.searchParams.get("uddg");
    return target ? decodeURIComponent(target) : u.href;
  } catch (e) { return null; }
}

async function search(q, offset) {
  const body = new URLSearchParams({ q, kl: "us-en" });
  if (offset) { body.set("s", String(offset)); body.set("dc", String(offset + 1)); }
  const r = await fetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded", "Accept": "text/html" },
    body
  });
  const html = await r.text();
  const results = [];
  const blocks = html.split(/class="result results_links/).slice(1);
  for (const b of blocks) {
    if (b.includes("result--ad")) continue;
    const a = b.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    const url = realUrl(a[1]);
    if (!url || url.includes("duckduckgo.com/y.js")) continue;
    const sn = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/);
    results.push({ title: clean(a[2]), url, snippet: sn ? clean(sn[1]) : "" });
  }
  if (!results.length && /anomaly|captcha|challenge/i.test(html)) {
    throw new Error("DuckDuckGo asked for a robot check. Try again in a minute.");
  }
  return results;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/" || url.pathname === "/proxy") {
    return fs.readFile(path.join(__dirname, "proxy.html"), "utf8", (err, html) =>
      err ? send(res, 500, { error: "proxy.html missing" }) : send(res, 200, html, "text/html"));
  }
  if (url.pathname === "/healthz") return send(res, 200, { ok: true });
  if (url.pathname === "/api/search") {
    const q = (url.searchParams.get("q") || "").trim().slice(0, 300);
    const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0);
    if (!q) return send(res, 400, { error: "Type something to search." });
    try {
      return send(res, 200, { q, offset, results: await search(q, offset) });
    } catch (e) {
      return send(res, 502, { error: e.message || "Search failed." });
    }
  }
  send(res, 404, { error: "not found" });
}).listen(PORT, "0.0.0.0", () => console.log("Listening on " + PORT));
