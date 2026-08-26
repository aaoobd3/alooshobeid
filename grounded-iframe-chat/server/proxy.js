// Proxy for the target website.
//
// Two jobs:
//   1. GET /__proxy?url=...  -> fetch the page, strip framing/CSP headers so it
//      can be iframed, inject a <base> tag (so relative assets still load from
//      the origin) and our instrumentation script (so it becomes same-origin to
//      the parent and we can pick elements + capture network calls).
//   2. ALL /__fetch?url=...  -> transparent pass-through for the page's own
//      fetch()/XHR calls. This both dodges CORS (responses come back
//      same-origin) and lets the browser instrumentation read the payloads.
//
// PoC scope: this is a pragmatic proxy, not a bullet-proof one. Sites that hard-
// require auth cookies, aggressive anti-framing, or exotic bundling may not load
// perfectly. It works well for the intended demo: a dashboard you can reach.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The instrumentation script, inlined into every proxied page so it is not
// subject to the injected <base> (a root-relative <script src> would resolve
// against the target origin, not ours).
const INJECT_SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'inject.js'), 'utf8');

const STRIP_HEADERS = new Set([
  'content-security-policy',
  'content-security-policy-report-only',
  'x-frame-options',
  'content-encoding',
  'content-length',
  'strict-transport-security',
  'x-content-type-options',
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
  'permissions-policy',
]);

function normalizeUrl(raw) {
  if (!raw) return null;
  let u = raw.trim();
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try {
    return new URL(u);
  } catch {
    return null;
  }
}

function buildInjection(targetUrl) {
  const safeTarget = JSON.stringify(targetUrl);
  return (
    `<base href="${targetUrl}">` +
    `<script>window.__GIC_TARGET__ = ${safeTarget};</script>` +
    `<script>${INJECT_SRC}</script>`
  );
}

function injectIntoHtml(html, targetUrl) {
  const injection = buildInjection(targetUrl);
  // Insert right after <head ...> so our fetch/XHR patches run before page code.
  const headOpen = html.match(/<head[^>]*>/i);
  if (headOpen) {
    const idx = headOpen.index + headOpen[0].length;
    return html.slice(0, idx) + injection + html.slice(idx);
  }
  const htmlOpen = html.match(/<html[^>]*>/i);
  if (htmlOpen) {
    const idx = htmlOpen.index + htmlOpen[0].length;
    return html.slice(0, idx) + '<head>' + injection + '</head>' + html.slice(idx);
  }
  return injection + html;
}

export async function handleProxy(req, res) {
  const target = normalizeUrl(req.query.url);
  if (!target) {
    res.status(400).send('Invalid or missing ?url=');
    return;
  }

  let upstream;
  try {
    upstream = await fetch(target.href, {
      headers: {
        'user-agent': req.get('user-agent') || 'Mozilla/5.0 (GroundedIframeChat PoC)',
        accept: req.get('accept') || 'text/html,application/xhtml+xml,*/*',
        'accept-language': req.get('accept-language') || 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    });
  } catch (err) {
    res
      .status(502)
      .send(`<h2>Proxy failed to load the page</h2><pre>${escapeHtml(err.message)}</pre>`);
    return;
  }

  const contentType = upstream.headers.get('content-type') || '';

  // Non-HTML documents: pass through untouched (rare for a top-level load).
  if (!contentType.includes('text/html')) {
    copyHeaders(upstream, res);
    res.status(upstream.status);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
    return;
  }

  const html = await upstream.text();
  const injected = injectIntoHtml(html, target.href);

  copyHeaders(upstream, res);
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.status(upstream.status).send(injected);
}

// Transparent pass-through for the page's own API/asset requests, so responses
// are same-origin (no CORS) and can be read by the browser instrumentation.
export async function handleFetch(req, res) {
  const target = normalizeUrl(req.query.url);
  if (!target) {
    res.status(400).json({ error: 'Invalid or missing ?url=' });
    return;
  }

  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const key = k.toLowerCase();
    if (['host', 'connection', 'content-length', 'accept-encoding', 'origin', 'referer'].includes(key)) continue;
    if (key.startsWith('x-gic')) continue;
    headers[k] = v;
  }

  let body;
  if (!['GET', 'HEAD'].includes(req.method)) {
    body = req.rawBody && req.rawBody.length ? req.rawBody : undefined;
  }

  let upstream;
  try {
    upstream = await fetch(target.href, {
      method: req.method,
      headers,
      body,
      redirect: 'follow',
    });
  } catch (err) {
    res.status(502).json({ error: err.message });
    return;
  }

  copyHeaders(upstream, res);
  // Same-origin from the iframe's perspective, but be permissive just in case.
  res.setHeader('access-control-allow-origin', '*');
  res.status(upstream.status);
  const buf = Buffer.from(await upstream.arrayBuffer());
  res.send(buf);
}

function copyHeaders(upstream, res) {
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (STRIP_HEADERS.has(lower)) return;
    if (lower === 'set-cookie') return; // avoid leaking cookies across origins in this PoC
    try {
      res.setHeader(key, value);
    } catch {
      /* ignore invalid header */
    }
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
