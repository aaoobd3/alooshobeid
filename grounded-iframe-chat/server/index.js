import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleProxy, handleFetch } from './proxy.js';
import { runChat } from './agent.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const app = express();

// Capture the raw body for /__fetch pass-through (so we can forward POST bodies
// verbatim), while still parsing JSON for our own /api routes.
app.use('/__fetch', express.raw({ type: '*/*', limit: '25mb' }), (req, _res, next) => {
  req.rawBody = req.body && req.body.length ? req.body : undefined;
  next();
});
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Proxy endpoints.
app.get('/__proxy', handleProxy);
app.all('/__fetch', handleFetch);

// Chat — Server-Sent Events stream.
app.post('/api/chat', async (req, res) => {
  const { systemPrompt = '', messages = [], context = {} } = req.body || {};

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  let closed = false;
  req.on('close', () => { closed = true; });

  try {
    for await (const chunk of runChat({ systemPrompt, messages, context })) {
      if (closed) break;
      send(chunk);
    }
  } catch (err) {
    if (!closed) send({ type: 'error', text: err.message });
  } finally {
    if (!closed) {
      send({ type: 'end' });
      res.end();
    }
  }
});

// Static UI.
app.use(express.static(path.join(__dirname, '..', 'public')));

app.listen(PORT, () => {
  console.log(`\n  Grounded Iframe Chat (PoC) running:  http://localhost:${PORT}\n`);
  console.log('  Uses your Claude subscription via the Agent SDK — no API key needed.');
  console.log('  Make sure Claude Code is installed and logged in (claude login).\n');
});
