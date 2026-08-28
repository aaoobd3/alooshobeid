// Injected into every proxied page. Runs same-origin to the parent app, so it
// can: (1) capture the page's fetch/XHR traffic, (2) let the user hover-pick
// components, (3) extract visible page text, and (4) keep navigation inside the
// proxy. Everything is reported to the parent window via postMessage.
(function () {
  if (window.__GIC_ACTIVE__) return;
  window.__GIC_ACTIVE__ = true;

  var PROXY_ORIGIN = location.origin;
  var TARGET = window.__GIC_TARGET__ || document.baseURI;

  function post(msg) {
    try {
      parent.postMessage(Object.assign({ __gic: true }, msg), '*');
    } catch (e) {}
  }

  function absolute(url) {
    try {
      return new URL(url, document.baseURI).href;
    } catch (e) {
      return String(url);
    }
  }

  function isOurProxy(absUrl) {
    return absUrl.indexOf(PROXY_ORIGIN + '/__fetch') === 0 || absUrl.indexOf(PROXY_ORIGIN + '/__proxy') === 0;
  }

  function proxied(absUrl) {
    return PROXY_ORIGIN + '/__fetch?url=' + encodeURIComponent(absUrl);
  }

  function shouldCaptureBody(contentType) {
    if (!contentType) return true; // unknown — try, guarded by size
    return /json|text|xml|javascript|graphql|urlencoded/i.test(contentType);
  }

  var networkSeq = 0;
  function reportNetwork(entry) {
    entry.id = 'n' + (++networkSeq);
    entry.ts = Date.now();
    // Cap sizes before sending across the wire.
    if (entry.resBody && entry.resBody.length > 8000) entry.resBody = entry.resBody.slice(0, 8000) + '…[truncated]';
    if (entry.reqBody && entry.reqBody.length > 2000) entry.reqBody = entry.reqBody.slice(0, 2000) + '…[truncated]';
    post({ type: 'network', entry: entry });
  }

  // ---- fetch() patch -------------------------------------------------------
  var origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (input, init) {
      var url, method, reqBody;
      try {
        if (input && typeof input === 'object' && 'url' in input) {
          url = input.url;
          method = (init && init.method) || input.method || 'GET';
        } else {
          url = String(input);
          method = (init && init.method) || 'GET';
        }
        reqBody = init && typeof init.body === 'string' ? init.body : undefined;
      } catch (e) {}

      var abs = absolute(url);
      if (isOurProxy(abs) || abs.indexOf('data:') === 0 || abs.indexOf('blob:') === 0) {
        return origFetch.apply(this, arguments);
      }

      var newArgs = [proxied(abs), init];
      // If input was a Request object we can't easily reuse it after changing the
      // URL, so fall back to (url, init-ish).
      if (input && typeof input === 'object' && 'url' in input && !init) {
        newArgs[1] = {
          method: input.method,
          headers: input.headers,
          credentials: input.credentials,
        };
      }

      return origFetch.apply(this, newArgs).then(function (resp) {
        try {
          var ct = resp.headers.get('content-type') || '';
          if (shouldCaptureBody(ct)) {
            resp
              .clone()
              .text()
              .then(function (body) {
                reportNetwork({ method: method, url: abs, status: resp.status, reqBody: reqBody, resBody: body });
              })
              .catch(function () {
                reportNetwork({ method: method, url: abs, status: resp.status, reqBody: reqBody });
              });
          } else {
            reportNetwork({ method: method, url: abs, status: resp.status, reqBody: reqBody });
          }
        } catch (e) {}
        return resp;
      });
    };
  }

  // ---- XMLHttpRequest patch ------------------------------------------------
  var XHR = window.XMLHttpRequest;
  if (XHR) {
    var origOpen = XHR.prototype.open;
    var origSend = XHR.prototype.send;
    XHR.prototype.open = function (method, url) {
      this.__gic = { method: method || 'GET', url: absolute(url) };
      var abs = this.__gic.url;
      var rewritten = isOurProxy(abs) || abs.indexOf('data:') === 0 ? url : proxied(abs);
      return origOpen.apply(this, [method, rewritten].concat([].slice.call(arguments, 2)));
    };
    XHR.prototype.send = function (body) {
      var self = this;
      if (self.__gic) {
        self.__gic.reqBody = typeof body === 'string' ? body : undefined;
        self.addEventListener('load', function () {
          try {
            var ct = self.getResponseHeader && self.getResponseHeader('content-type');
            var resBody;
            if (shouldCaptureBody(ct)) {
              try { resBody = self.responseText; } catch (e) {}
            }
            reportNetwork({
              method: self.__gic.method,
              url: self.__gic.url,
              status: self.status,
              reqBody: self.__gic.reqBody,
              resBody: resBody,
            });
          } catch (e) {}
        });
      }
      return origSend.apply(this, arguments);
    };
  }

  // ---- Page text extraction ------------------------------------------------
  function extractPage() {
    var text = '';
    try {
      text = (document.body && document.body.innerText) || '';
    } catch (e) {}
    if (text.length > 45000) text = text.slice(0, 45000) + '…[truncated]';
    post({ type: 'page', title: document.title || '', url: TARGET, text: text });
  }

  // ---- Element picking -----------------------------------------------------
  var inspecting = false;
  var current = null;
  var box = null;
  var addBtn = null;

  function buildOverlay() {
    if (box) return;
    box = document.createElement('div');
    box.style.cssText =
      'position:fixed;z-index:2147483646;pointer-events:none;border:2px solid #6d5efc;' +
      'background:rgba(109,94,252,0.12);border-radius:4px;transition:all .04s ease;display:none;';
    addBtn = document.createElement('div');
    addBtn.textContent = '⊕ add to chat';
    addBtn.style.cssText =
      'position:fixed;z-index:2147483647;pointer-events:auto;cursor:pointer;display:none;' +
      'background:#6d5efc;color:#fff;font:600 12px/1.4 system-ui,sans-serif;padding:4px 8px;' +
      'border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,.25);user-select:none;';
    addBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (current) captureElement(current);
    });
    document.documentElement.appendChild(box);
    document.documentElement.appendChild(addBtn);
  }

  function selectorFor(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return el.tagName.toLowerCase() + '#' + el.id;
    var sel = el.tagName.toLowerCase();
    if (el.className && typeof el.className === 'string') {
      var cls = el.className.trim().split(/\s+/).slice(0, 3).join('.');
      if (cls) sel += '.' + cls;
    }
    var parent = el.parentElement;
    if (parent) {
      var idx = Array.prototype.indexOf.call(parent.children, el) + 1;
      sel += ':nth-child(' + idx + ')';
    }
    return sel;
  }

  function captureElement(el) {
    var attrs = {};
    ['role', 'aria-label', 'title', 'alt', 'href', 'data-testid', 'name', 'placeholder'].forEach(function (a) {
      var v = el.getAttribute && el.getAttribute(a);
      if (v) attrs[a] = v;
    });
    var text = (el.innerText || el.textContent || '').trim();
    if (text.length > 4000) text = text.slice(0, 4000) + '…[truncated]';
    post({
      type: 'element',
      element: {
        selector: selectorFor(el),
        tag: el.tagName ? el.tagName.toLowerCase() : '',
        text: text,
        attrs: attrs,
      },
    });
    // brief confirmation flash
    if (box) {
      box.style.borderColor = '#22c55e';
      box.style.background = 'rgba(34,197,94,0.18)';
      setTimeout(function () {
        if (box) {
          box.style.borderColor = '#6d5efc';
          box.style.background = 'rgba(109,94,252,0.12)';
        }
      }, 250);
    }
  }

  function onMove(e) {
    if (!inspecting) return;
    var el = e.target;
    if (!el || el === box || el === addBtn) return;
    current = el;
    var r = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = r.left + 'px';
    box.style.top = r.top + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
    addBtn.style.display = 'block';
    var top = r.top - 24;
    if (top < 2) top = r.top + 2;
    addBtn.style.left = Math.max(2, r.left) + 'px';
    addBtn.style.top = top + 'px';
  }

  function setInspect(on) {
    inspecting = on;
    buildOverlay();
    if (on) {
      document.addEventListener('mousemove', onMove, true);
    } else {
      document.removeEventListener('mousemove', onMove, true);
      if (box) box.style.display = 'none';
      if (addBtn) addBtn.style.display = 'none';
      current = null;
    }
    post({ type: 'inspect', on: on });
  }

  // ---- Keep navigation inside the proxy ------------------------------------
  document.addEventListener(
    'click',
    function (e) {
      if (inspecting) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href.indexOf('#') === 0 || href.indexOf('javascript:') === 0) return;
      var abs = absolute(href);
      if (!/^https?:/i.test(abs)) return;
      var targetAttr = a.getAttribute('target');
      if (targetAttr && targetAttr !== '_self') return; // let new tabs be
      e.preventDefault();
      location.href = PROXY_ORIGIN + '/__proxy?url=' + encodeURIComponent(abs);
    },
    true
  );

  // ---- Parent -> iframe messages ------------------------------------------
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || !d.__gicCmd) return;
    if (d.cmd === 'setInspect') setInspect(!!d.on);
    else if (d.cmd === 'extract') extractPage();
  });

  // ---- Boot ----------------------------------------------------------------
  function boot() {
    buildOverlay();
    post({ type: 'ready', url: TARGET, title: document.title || '' });
    extractPage();
    // SPAs often render after load — grab text again shortly after.
    setTimeout(extractPage, 1500);
    setTimeout(extractPage, 4000);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();
