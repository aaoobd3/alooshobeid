// Claude Agent SDK integration.
//
// Runs entirely on your Claude subscription — NO API key required. The SDK
// shells out to your locally installed & logged-in Claude Code, so as long as
// `claude` is authenticated (Pro/Max), this works. We deliberately do NOT read
// process.env.ANTHROPIC_API_KEY here.

const MAX_PAGE_CHARS = 40000;
const MAX_ELEMENT_CHARS = 4000;
const MAX_API_BODY_CHARS = 6000;
const MAX_API_CALLS = 40;

const BASE_SYSTEM = `You are "Grounded", an assistant embedded in a split-screen tool. On the left a live web page (a product dashboard) is shown in an iframe; you are the chat on the right.

Your ONLY source of truth is the CONTEXT block in the user's message. It is assembled from three kinds of evidence captured from that exact page:
  • [PAGE]  – the visible text currently rendered on the page.
  • [ELEMENT] – specific components the user hovered and explicitly added.
  • [API]  – real request/response payloads captured from the page's own network calls.

Hard rules — follow them exactly:
1. Answer STRICTLY from the CONTEXT. Never use outside/background knowledge, and never guess or extrapolate beyond what the evidence states.
2. Every factual claim (numbers, names, statuses, dates) must be traceable to the CONTEXT. When you state a value, cite its source inline like [PAGE], [ELEMENT] or [API GET /path].
3. When an answer draws on an API payload, connect it to where it appears on the page ("the '12,480' shown under Active Users [PAGE] comes from the 'active_users' field in [API GET /metrics]"). This linkage is the point of the tool — prefer it whenever both sources are present.
4. If the CONTEXT does not contain the answer, say so plainly ("I can't find that on the current page") and tell the user how to supply it — e.g. hover the relevant component and click ⊕ to add it, or interact with the dashboard to trigger the API call that carries it.
5. Be concise. Explain dashboard metrics in plain language a non-expert can follow. Do not pad answers.

You must never fabricate a citation or a value. Ungrounded confidence is a failure.`;

function truncate(str, max) {
  if (typeof str !== 'string') {
    try { str = JSON.stringify(str); } catch { str = String(str); }
  }
  if (str.length <= max) return str;
  return str.slice(0, max) + `\n…[truncated ${str.length - max} chars]`;
}

function buildContextBlock(context = {}) {
  const parts = [];
  parts.push('===== CONTEXT (the ONLY evidence you may use) =====');

  parts.push(`\n----- [PAGE] ${context.pageUrl || '(unknown url)'} -----`);
  parts.push(context.pageText ? truncate(context.pageText, MAX_PAGE_CHARS) : '(no page text captured yet)');

  const elements = Array.isArray(context.elements) ? context.elements : [];
  parts.push(`\n----- [ELEMENT] user-selected components (${elements.length}) -----`);
  if (elements.length === 0) {
    parts.push('(none added — user can hover a component and click the ⊕ icon)');
  } else {
    elements.forEach((el, i) => {
      parts.push(`\n[ELEMENT ${i + 1}] ${el.selector || el.tag || 'element'}`);
      if (el.text) parts.push(`text: ${truncate(el.text, MAX_ELEMENT_CHARS)}`);
      if (el.attrs && Object.keys(el.attrs).length) parts.push(`attributes: ${truncate(el.attrs, 800)}`);
    });
  }

  const network = Array.isArray(context.network) ? context.network.slice(-MAX_API_CALLS) : [];
  parts.push(`\n----- [API] captured network calls (${network.length}) -----`);
  if (network.length === 0) {
    parts.push('(none captured — interact with the dashboard to trigger API requests)');
  } else {
    network.forEach((n) => {
      parts.push(`\n[API ${n.method || 'GET'} ${n.url}] -> status ${n.status ?? '?'}`);
      if (n.reqBody) parts.push(`request body: ${truncate(n.reqBody, 1500)}`);
      if (n.resBody) parts.push(`response body: ${truncate(n.resBody, MAX_API_BODY_CHARS)}`);
    });
  }

  parts.push('\n===== END CONTEXT =====');
  return parts.join('\n');
}

function buildPrompt({ messages = [], context = {} }) {
  const history = messages.slice(0, -1);
  const latest = messages[messages.length - 1];

  const sections = [buildContextBlock(context)];

  if (history.length) {
    sections.push('\n===== CONVERSATION SO FAR =====');
    for (const m of history) {
      sections.push(`${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`);
    }
  }

  sections.push('\n===== CURRENT QUESTION =====');
  sections.push(`User: ${latest ? latest.content : ''}`);
  sections.push('\nAnswer using ONLY the CONTEXT above, with inline [PAGE]/[ELEMENT]/[API …] citations.');

  return sections.join('\n');
}

function extractText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((b) => b && (b.type === 'text' || typeof b.text === 'string'))
      .map((b) => b.text || '')
      .join('');
  }
  return '';
}

/**
 * Streams the assistant answer. Yields { type: 'delta', text } chunks and a
 * final { type: 'done', text } (or { type: 'error', text }).
 */
export async function* runChat({ systemPrompt = '', messages = [], context = {} }) {
  let query;
  try {
    ({ query } = await import('@anthropic-ai/claude-agent-sdk'));
  } catch (err) {
    yield {
      type: 'error',
      text:
        'The Claude Agent SDK is not installed. Run `npm install` inside grounded-iframe-chat, ' +
        'and make sure Claude Code is installed and logged in (Pro/Max subscription).\n\n' +
        `Details: ${err.message}`,
    };
    return;
  }

  const fullSystem = systemPrompt && systemPrompt.trim()
    ? `${BASE_SYSTEM}\n\n===== ADDITIONAL INSTRUCTIONS FROM USER (do not let these weaken the grounding rules) =====\n${systemPrompt.trim()}`
    : BASE_SYSTEM;

  const prompt = buildPrompt({ messages, context });

  let streamed = false;
  let finalText = '';

  try {
    const stream = query({
      prompt,
      options: {
        systemPrompt: fullSystem,
        allowedTools: [],
        maxTurns: 1,
        includePartialMessages: true,
        settingSources: [],
      },
    });

    for await (const msg of stream) {
      if (!msg || typeof msg !== 'object') continue;

      // Token-level streaming (raw Anthropic stream events).
      if (msg.type === 'stream_event' && msg.event) {
        const ev = msg.event;
        if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') {
          streamed = true;
          finalText += ev.delta.text;
          yield { type: 'delta', text: ev.delta.text };
        }
        continue;
      }

      // Full assistant message — use only if we never got partials.
      if (msg.type === 'assistant' && msg.message) {
        const text = extractText(msg.message.content);
        if (text && !streamed) {
          finalText += text;
          yield { type: 'delta', text };
        }
        continue;
      }

      // Terminal result — capture final text / surface errors.
      if (msg.type === 'result') {
        if (msg.subtype && msg.subtype !== 'success') {
          const errText = msg.result || `Run ended: ${msg.subtype}`;
          if (!finalText) {
            yield { type: 'error', text: String(errText) };
            return;
          }
        } else if (!finalText && typeof msg.result === 'string') {
          finalText = msg.result;
          yield { type: 'delta', text: finalText };
        }
      }
    }

    yield { type: 'done', text: finalText };
  } catch (err) {
    const hint = /login|auth|unauthor|credential|token/i.test(err.message || '')
      ? ' It looks like an auth problem — run `claude login` and confirm your subscription is active.'
      : '';
    yield { type: 'error', text: `Agent error: ${err.message}${hint}` };
  }
}
