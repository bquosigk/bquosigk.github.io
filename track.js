/* First-party, cookie-free analytics for usvoterguide.info. Sends pageviews and key actions to /api/collect.
   No cookies or persistent IDs: a random per-tab-session id lives in sessionStorage only. Honors Do Not Track / Global Privacy Control.
   The server derives country/region and device class, then discards the IP and user agent. See /about/ for the privacy note. */
(function () {
  'use strict';
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  if (/^\/admin(\/|$)/.test(location.pathname)) return;
  var EP = '/api/collect', sid = null, qs = new URLSearchParams(location.search), test = qs.get('vg_test') === '1' ? 1 : 0;
  function rand() { var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  try { sid = sessionStorage.getItem('vg_sid'); if (!sid) { sid = rand(); sessionStorage.setItem('vg_sid', sid); } } catch (e) { sid = sid || rand(); }
  function post(body) {
    var s = JSON.stringify(body);
    try { if (navigator.sendBeacon && navigator.sendBeacon(EP, new Blob([s], { type: 'text/plain' }))) return; } catch (e) {}
    try { fetch(EP, { method: 'POST', body: s, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(function () {}); } catch (e) {}
  }
  function ev(t, extra) { var o = { t: t, p: location.pathname, sid: sid }; if (test) o.test = 1; for (var k in extra) o[k] = extra[k]; return o; }
  function send(t, extra) { post(ev(t, extra)); }
  function txt(el) { return (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80); }

  // pageview
  var u = {}; ['source', 'medium', 'campaign', 'term', 'content'].forEach(function (k) { var v = qs.get('utm_' + k); if (v) u[k] = v; });
  send('pageview', { r: document.referrer || '', u: u });

  // searches (debounced; any search box)
  var timers = new WeakMap(), lastVal = new WeakMap();
  document.addEventListener('input', function (e) {
    var el = e.target; if (!el || el.tagName !== 'INPUT' || el.type !== 'search') return;
    clearTimeout(timers.get(el));
    timers.set(el, setTimeout(function () {
      var v = (el.value || '').trim(); if (v.length < 2 || lastVal.get(el) === v) return; lastVal.set(el, v);
      send('search', { l: el.id || el.name || 'search', v: v });
    }, 1500));
  }, true);

  // filters (selects, number/checkbox/radio inputs)
  document.addEventListener('change', function (e) {
    var el = e.target; if (!el || !el.tagName) return; var tag = el.tagName, v;
    if (tag === 'SELECT') v = el.options[el.selectedIndex] ? el.options[el.selectedIndex].text : el.value;
    else if (tag === 'INPUT' && /^(number|checkbox|radio)$/.test(el.type)) v = el.type === 'checkbox' ? String(el.checked) : el.value;
    else return;
    send('filter', { l: el.id || el.name || el.getAttribute('aria-label') || tag.toLowerCase(), v: v });
  }, true);

  // downloads + outbound links
  function click(e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
    var url; try { url = new URL(a.href, location.href); } catch (x) { return; }
    if (!/^https?:$/.test(url.protocol)) return;
    var isFile = a.hasAttribute('download') || /\.(pdf|csv|xlsx?|zip|json|docx?|pptx?|txt|xml)$/i.test(url.pathname);
    if (isFile) send('download', { l: txt(a), v: url.hostname === location.hostname ? url.pathname : url.hostname + url.pathname });
    else if (url.hostname !== location.hostname) send('outbound', { l: txt(a), v: url.hostname + url.pathname });
  }
  document.addEventListener('click', click, true);
  document.addEventListener('auxclick', function (e) { if (e.button === 1) click(e); }, true);

  // Core Web Vitals (first-party, real users), reported once when the page is hidden
  var lcp = 0, cls = 0, inp = 0, sent = false;
  try { new PerformanceObserver(function (l) { var e = l.getEntries(); if (e.length) lcp = e[e.length - 1].startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (x) { if (!x.hadRecentInput) cls += x.value; }); }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (x) { if (x.interactionId && x.duration > inp) inp = x.duration; }); }).observe({ type: 'event', durationThreshold: 40, buffered: true }); } catch (e) {}
  function vitals() {
    if (sent) return; var out = [], nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (nav && nav.responseStart > 0) out.push(ev('vitals', { l: 'TTFB', n: Math.round(nav.responseStart) }));
    if (lcp) out.push(ev('vitals', { l: 'LCP', n: Math.round(lcp) }));
    out.push(ev('vitals', { l: 'CLS', n: Math.round(cls * 1000) / 1000 }));
    if (inp) out.push(ev('vitals', { l: 'INP', n: Math.round(inp) }));
    if (out.length) { sent = true; post(out); }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') vitals(); });
  addEventListener('pagehide', vitals);
})();
