# Grounded Iframe Chat — PoC

Load **any website (a dashboard) into an iframe**, with a **Claude chat assistant next to it** that answers questions **100% grounded** in what's actually on the page — the visible text, components you point at, and the **live API calls the page makes**.

Built on the **Claude Agent SDK** and runs on your **Claude subscription — no API key required**.

---

## What it does

| Capability | How |
|---|---|
| **Open a URL in an iframe** | The page is served through a local proxy (`/__proxy`) that strips anti-framing headers (`X-Frame-Options`, CSP), so almost any site can be embedded. |
| **Chat grounded in the page** | The assistant's *only* source of truth is the captured context. It refuses to answer from outside knowledge and cites `[PAGE]`, `[ELEMENT]`, or `[API …]` for every claim. |
| **Settings → system prompt** | The ⚙ button lets you set a custom system prompt (tone/behaviour). Grounding rules are always enforced on top and can't be overridden. |
| **Hover & add components** | Toggle **⌖ Inspect**, hover any element in the page; a **⊕ add to chat** icon appears. Click it to push that component's text into the agent's context. |
| **Live API / network capture** | The proxy injects a script that patches `fetch`/`XHR`. Every request/response the page makes is captured and fed to the assistant, so it can explain where a number on screen comes from. |
| **Page ↔ API linkage** | Because the assistant sees both the rendered page **and** the raw API payloads, it can connect them (e.g. *"the 12,480 under Active Users [PAGE] is the `active_users` field from [API GET /metrics]"*). |

---

## Why a proxy?

Browsers **forbid a parent page from reading the DOM or network traffic of a cross-origin iframe** (same-origin policy). To make element-picking and API-capture work on an arbitrary URL, the target site is served *through this app's own origin* via a lightweight proxy, which lets us inject an instrumentation script (`public/inject.js`). This is the standard trick for this kind of tool; a browser extension would be the other option.

---

## Requirements

- **Node.js 18+**
- **Claude Code installed and logged in** with an active **Pro/Max subscription**:
  ```bash
  npm install -g @anthropic-ai/claude-code   # if you don't have it
  claude login                               # log in with your subscription
  ```
  The Agent SDK uses this login — you do **not** need to set `ANTHROPIC_API_KEY`.

## Run

```bash
cd grounded-iframe-chat
npm install
npm start
```

Open **http://localhost:3000**.

1. Paste a dashboard URL and hit **Load**.
2. (Optional) Click **⌖ Inspect**, hover a chart/metric card, click **⊕ add to chat**.
3. Interact with the dashboard to trigger its API calls (they're captured automatically).
4. Ask the assistant things like:
   - *"Explain the metrics on this dashboard."*
   - *"Where does the Active Users number come from?"*
   - *"What changed compared to last period, according to the data?"*

The context bar above the chat shows what's captured: **📄 page**, **⊕ components**, **🛰 API calls**. Click **details** to inspect exactly what the model will see.

---

## How it's wired

```
Browser (localhost:3000)
├─ public/index.html + app.js   ← split-screen UI, collects context, streams chat
│    │
│    │  postMessage (page text, picked elements, captured API calls)
│    ▼
├─ <iframe src="/__proxy?url=TARGET">
│    └─ public/inject.js         ← patches fetch/XHR, element picker, text extractor
│
└─ server/
   ├─ index.js    ← Express: static UI, SSE /api/chat
   ├─ proxy.js    ← /__proxy (inject) + /__fetch (pass-through, dodges CORS)
   └─ agent.js    ← Claude Agent SDK, grounding system prompt, token streaming
```

- **`/__proxy?url=`** fetches the page, strips framing/CSP headers, injects `<base>` + `inject.js`.
- **`/__fetch?url=`** transparently forwards the page's own API calls so responses are same-origin (no CORS) and readable by the instrumentation.
- **`/api/chat`** streams the answer over Server-Sent Events using `query()` from `@anthropic-ai/claude-agent-sdk` with `allowedTools: []` (pure grounded Q&A, no tool use).

---

## PoC limitations (by design)

- Sites that **hard-require login cookies** may not fully render (the proxy doesn't forward your session). Best demoed on a dashboard reachable without auth, or one you can log into inside the iframe.
- Very aggressive SPAs / bundlers may not proxy perfectly. Use **↻ Re-scan** to re-read the page text after it renders.
- Cookies are **not** forwarded across origins (kept simple/safe for a PoC).
- Network capture reads text-like responses (JSON/text/XML), not binary.
- This is a proof of concept — not hardened for production (no auth, no SSRF allow-listing on the proxy). Run it locally.
