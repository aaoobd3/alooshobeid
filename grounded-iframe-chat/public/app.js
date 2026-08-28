// Frontend controller: loads the proxied page, collects grounding context from
// the iframe (page text, picked elements, captured API calls), and streams chat
// answers from the server.

const $ = (id) => document.getElementById(id);

const frame = $('frame');
const placeholder = $('frame-placeholder');

const state = {
  page: null, // { title, url, text }
  elements: [], // [{ selector, tag, text, attrs }]
  network: [], // [{ id, method, url, status, reqBody, resBody, ts }]
  messages: [], // [{ role, content }]
  systemPrompt: localStorage.getItem('gic.systemPrompt') || '',
  inspecting: false,
  streaming: false,
};

const NETWORK_LIMIT = 60;

// ---- URL loading -----------------------------------------------------------
$('url-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = $('url-input').value.trim();
  if (!raw) return;
  loadUrl(raw);
});

function loadUrl(raw) {
  // Reset per-page context (keep chat history + system prompt).
  state.page = null;
  state.elements = [];
  state.network = [];
  setInspect(false);
  renderContext();
  placeholder.style.display = 'none';
  frame.classList.add('show');
  frame.src = '/__proxy?url=' + encodeURIComponent(raw);
}

// ---- Messages from the injected instrumentation ----------------------------
window.addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow) return; // only trust our iframe
  const d = e.data;
  if (!d || !d.__gic) return;

  switch (d.type) {
    case 'ready':
      break;
    case 'page':
      state.page = { title: d.title, url: d.url, text: d.text };
      renderContext();
      break;
    case 'element':
      state.elements.push(d.element);
      renderContext();
      flashChip('chip-elements');
      break;
    case 'network':
      addNetwork(d.entry);
      renderContext();
      break;
    case 'inspect':
      state.inspecting = d.on;
      $('inspect-toggle').classList.toggle('active', d.on);
      break;
  }
});

function addNetwork(entry) {
  // De-dupe identical GETs (SPAs poll); keep the freshest, cap the list.
  if ((entry.method || 'GET').toUpperCase() === 'GET') {
    const existing = state.network.findIndex((n) => n.url === entry.url && n.method === entry.method);
    if (existing !== -1) state.network.splice(existing, 1);
  }
  state.network.push(entry);
  if (state.network.length > NETWORK_LIMIT) state.network = state.network.slice(-NETWORK_LIMIT);
}

function sendToFrame(cmd, extra) {
  if (!frame.contentWindow) return;
  frame.contentWindow.postMessage(Object.assign({ __gicCmd: true, cmd }, extra || {}), '*');
}

// ---- Inspect / re-scan -----------------------------------------------------
$('inspect-toggle').addEventListener('click', () => setInspect(!state.inspecting));
function setInspect(on) {
  state.inspecting = on;
  $('inspect-toggle').classList.toggle('active', on);
  sendToFrame('setInspect', { on });
}

$('rescan').addEventListener('click', () => sendToFrame('extract'));

// ---- Context UI ------------------------------------------------------------
function renderContext() {
  const chipPage = $('chip-page');
  chipPage.querySelector('span').textContent = state.page
    ? (state.page.title || state.page.url || 'page').slice(0, 26)
    : 'no page';
  chipPage.classList.toggle('on', !!state.page);

  const chipEl = $('chip-elements');
  chipEl.querySelector('span').textContent = state.elements.length;
  chipEl.classList.toggle('on', state.elements.length > 0);

  const chipNet = $('chip-network');
  chipNet.querySelector('span').textContent = state.network.length;
  chipNet.classList.toggle('on', state.network.length > 0);
}

function flashChip(id) {
  const chip = $(id);
  chip.style.transition = 'transform .12s';
  chip.style.transform = 'scale(1.15)';
  setTimeout(() => (chip.style.transform = 'scale(1)'), 130);
}

$('clear-context').addEventListener('click', () => {
  state.elements = [];
  state.network = [];
  renderContext();
});

// ---- Context detail drawer -------------------------------------------------
$('ctx-detail-btn').addEventListener('click', () => {
  renderCtxDetail();
  $('ctx-modal').classList.remove('hidden');
});
$('ctx-close').addEventListener('click', () => $('ctx-modal').classList.add('hidden'));

function renderCtxDetail() {
  const body = $('ctx-body');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  let html = '';

  html += '<div class="ctx-section"><h4>📄 Page text</h4>';
  if (state.page && state.page.text) {
    html += `<div class="ctx-item"><div class="meta"><span>${esc(state.page.url)}</span><span>${state.page.text.length} chars</span></div><pre>${esc(state.page.text.slice(0, 1500))}${state.page.text.length > 1500 ? '\n…' : ''}</pre></div>`;
  } else {
    html += '<div class="empty">No page text captured.</div>';
  }
  html += '</div>';

  html += `<div class="ctx-section"><h4>⊕ Added components (${state.elements.length})</h4>`;
  if (state.elements.length) {
    state.elements.forEach((el, i) => {
      html += `<div class="ctx-item"><div class="meta"><span>${esc(el.selector || el.tag)}</span><span class="rm" data-el="${i}">remove</span></div><pre>${esc((el.text || '').slice(0, 500))}</pre></div>`;
    });
  } else {
    html += '<div class="empty">Use ⌖ Inspect, hover a component, click ⊕.</div>';
  }
  html += '</div>';

  html += `<div class="ctx-section"><h4>🛰 API calls (${state.network.length})</h4>`;
  if (state.network.length) {
    state.network
      .slice()
      .reverse()
      .forEach((n) => {
        html += `<div class="ctx-item"><div class="meta"><span>${esc(n.method)} ${esc(shortUrl(n.url))}</span><span>${n.status ?? '?'}</span></div>`;
        if (n.resBody) html += `<pre>${esc(n.resBody.slice(0, 600))}</pre>`;
        html += '</div>';
      });
  } else {
    html += '<div class="empty">Interact with the dashboard to trigger API calls.</div>';
  }
  html += '</div>';

  body.innerHTML = html;
  body.querySelectorAll('.rm[data-el]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.elements.splice(Number(btn.dataset.el), 1);
      renderContext();
      renderCtxDetail();
    })
  );
}

function shortUrl(u) {
  try {
    const url = new URL(u);
    return url.pathname + (url.search ? url.search.slice(0, 40) : '');
  } catch {
    return u;
  }
}

// ---- Settings --------------------------------------------------------------
$('settings-btn').addEventListener('click', () => {
  $('system-prompt').value = state.systemPrompt;
  $('settings-modal').classList.remove('hidden');
});
$('settings-close').addEventListener('click', () => $('settings-modal').classList.add('hidden'));
$('settings-save').addEventListener('click', () => {
  state.systemPrompt = $('system-prompt').value;
  localStorage.setItem('gic.systemPrompt', state.systemPrompt);
  $('settings-modal').classList.add('hidden');
});

// ---- Chat ------------------------------------------------------------------
const chatInput = $('chat-input');
chatInput.addEventListener('input', () => {
  chatInput.style.height = 'auto';
  chatInput.style.height = Math.min(chatInput.scrollHeight, 140) + 'px';
});
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    $('chat-form').requestSubmit();
  }
});

$('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.streaming) return;
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = '';
  chatInput.style.height = 'auto';
  sendChat(text);
});

function addBubble(role, text, cls) {
  const chat = $('chat');
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + (cls || role);
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.innerHTML = renderMarkdownish(text);
  wrap.appendChild(bubble);
  chat.appendChild(wrap);
  chat.scrollTop = chat.scrollHeight;
  return bubble;
}

function renderMarkdownish(text) {
  const esc = String(text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  return esc
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    // highlight [PAGE] [ELEMENT n] [API ...] citations
    .replace(/\[(PAGE|ELEMENT[^\]]*|API[^\]]*)\]/g, '<span class="cite">[$1]</span>');
}

async function sendChat(text) {
  addBubble('user', text);
  state.messages.push({ role: 'user', content: text });

  const bubble = addBubble('assistant', '');
  bubble.innerHTML = '<span class="typing">▍</span>';
  state.streaming = true;
  $('send-btn').disabled = true;

  let answer = '';
  try {
    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemPrompt: state.systemPrompt,
        messages: state.messages,
        context: {
          pageUrl: state.page?.url,
          pageText: state.page?.text || '',
          elements: state.elements,
          network: state.network,
        },
      }),
    });

    if (!resp.ok || !resp.body) throw new Error('Server error ' + resp.status);

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop();
      for (const evt of events) {
        const line = evt.split('\n').find((l) => l.startsWith('data: '));
        if (!line) continue;
        let payload;
        try { payload = JSON.parse(line.slice(6)); } catch { continue; }

        if (payload.type === 'delta') {
          answer += payload.text;
          bubble.innerHTML = renderMarkdownish(answer);
          $('chat').scrollTop = $('chat').scrollHeight;
        } else if (payload.type === 'error') {
          bubble.parentElement.className = 'msg error';
          bubble.innerHTML = renderMarkdownish(payload.text);
        } else if (payload.type === 'done') {
          if (payload.text) answer = payload.text;
        }
      }
    }

    if (answer.trim()) {
      bubble.innerHTML = renderMarkdownish(answer);
      state.messages.push({ role: 'assistant', content: answer });
    } else if (bubble.parentElement.className !== 'msg error') {
      bubble.innerHTML = '<span class="typing">(no response)</span>';
    }
  } catch (err) {
    bubble.parentElement.className = 'msg error';
    bubble.innerHTML = renderMarkdownish('Request failed: ' + err.message);
  } finally {
    state.streaming = false;
    $('send-btn').disabled = false;
  }
}

renderContext();
