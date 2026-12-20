// Core 0.6 pilot · Home Base side (local development copy only).
// Home Base is the sole publisher. Opt-in: nothing pairs or sends until you
// paste a one-time code, and the first copy waits for you to check it. After
// that, each successful local save sends a schedule-only projection built by
// schedule.js (HBSchedule). Never the full state: no clients, notes, prices,
// cars or raw booking IDs. Local saving never depends on Core.

export const RELAY = 'http://127.0.0.1:47831';
const CODE = /^[\w-]{1,64}\.[\w-]{1,64}$/;

export function createPilot({win, host, sync, writer = win.HBSchedule, base = RELAY, send,
  retryEvery = 20000, now = () => Date.now()}) {
  const doc = win.document;
  const fetcher = send || ((url, options) => win.fetch(url, options));
  let phase = 'off', token = null, pub = null, preview = null;
  let lastSent = 0, offlineSince = 0, problem = '', warning = '', timer = null, dock = null, stopped = false;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const at = ms => new Date(ms).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');

  function schedule() {
    win.clearTimeout(timer);
    timer = null;
    if (!stopped && pub?.waiting && phase === 'on' && doc.visibilityState === 'visible') timer = win.setTimeout(retry, retryEvery);
  }
  function end(message) {
    pub?.disconnect();
    pub = null; token = null; preview = null; offlineSince = 0; warning = '';
    phase = message ? 'ended' : 'off';
    problem = message || '';
    schedule(); draw();
  }
  // One place decides what an outcome means. Local saving has already happened.
  function outcome(e) {
    if (!e) { lastSent = now(); offlineSince = 0; problem = ''; return; }
    if (e.status === 401 || e.status === 403) return end(e.status === 401 ? 'Pair again.' : 'Pairing unavailable.');
    if (e.status === 412 || pub?.conflict) {
      // Never retry a conflict by replacing the revision: show the source again and wait for a tap.
      problem = 'Another version reached Core. Check Home Base, then publish again.';
      pub?.disconnect(); pub = null;
      check('conflict');
      return;
    }
    if (e.code === 'schedule-refused' || /skipped/i.test(e.message || '')) {
      warning = 'Not sent: ' + e.message + ' Saved here. Morning Prep keeps the last copy Core received.';
      return;
    }
    if (!e.status) { offlineSince ||= now(); problem = 'Core unavailable. Saved here. The newest copy goes when Core is back.'; return; }
    problem = e.message;
  }
  async function send1(state) {
    try { warning = ''; await pub.saved(state, {today: host.today(), version: host.version}); outcome(); }
    catch (e) { outcome(e); }
    finally { schedule(); draw(); }
  }
  async function retry() {
    if (!pub || phase !== 'on' || !pub.waiting) return schedule();
    try { await pub.retry(); outcome(); } catch (e) { outcome(e); }
    finally { schedule(); draw(); }
  }

  async function pair(code) {
    if (!CODE.test(code)) { problem = 'Enter the one-time code from the Core terminal.'; return draw(); }
    try {
      const result = await sync.pair(base, code, fetcher);
      if (result?.role !== 'homebase' || typeof result.token !== 'string') throw Error('Use a homebase invitation.');
      token = result.token; problem = '';
    } catch (e) { problem = e.message || 'Pairing failed.'; return draw(); }
    await check();
  }
  // A new publisher is a trust decision: show what would go, built from the saved state.
  async function check(next = 'review') {
    phase = next; preview = null; warning = '';
    try {
      const state = await host.load();
      if (!state) throw Error('Nothing saved in Home Base yet.');
      const {counts} = writer.build(state, {today: host.today(), version: host.version});
      preview = counts;
    } catch (e) { warning = e.message; }
    draw();
  }
  async function publish() {
    if (!token || (phase !== 'review' && phase !== 'conflict')) return;
    pub?.disconnect();
    pub = sync.publisher({base, token, send: fetcher, writer});
    phase = 'on'; problem = '';
    // Rebuild from the latest persisted state, so a closed tab or a missed save never matters.
    const state = await host.load();
    if (state) await send1(state); else draw();
  }

  function inner() {
    const head = '<b>Core pilot · Home Base</b>';
    if (phase === 'off' || phase === 'ended') {
      return head + (problem ? `<p role="alert">${esc(problem)}</p>` : '') +
        `<p>${phase === 'ended' ? 'Disconnected.' : 'Off.'} Optional. Sends a schedule-only copy to Morning Prep on this computer after each save.</p>
<form id="corePilotPair"><input name="code" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="One-time Core code" placeholder="One-time code from the Core terminal" required>
<button>${phase === 'ended' ? 'Pair again' : 'Turn on'}</button></form>`;
    }
    const close = '<button type="button" data-pilot="disconnect">Disconnect</button>';
    if (phase === 'review' || phase === 'conflict') {
      const c = preview;
      return head + (problem ? `<p role="alert">${esc(problem)}</p>` : '') + (warning ? `<p role="alert">${esc(warning)}</p>` : '') +
        (c ? `<p>Check before the first copy goes: ${plural(c.bookings, 'upcoming booking')}${c.noTime ? ` (${c.noTime} with no start time)` : ''} and ${plural(c.services, 'service average')}. Only dates, times, service names and matching codes leave Home Base.</p>
<button type="button" data-pilot="publish">Publish this copy</button>` : '<button type="button" data-pilot="check">Check again</button>') + ' ' + close;
    }
    const state = offlineSince ? `Offline since ${at(offlineSince)}` : lastSent ? `Sent ${at(lastSent)}` : 'Connected';
    return head + `<p>${esc(state)}${pub?.waiting ? ' · newest copy waiting' : ''}</p>` +
      (problem ? `<p role="alert">${esc(problem)}</p>` : '') + (warning ? `<p role="alert">${esc(warning)}</p>` : '') +
      (pub?.waiting ? '<button type="button" data-pilot="retry">Retry now</button> ' : '') + close;
  }
  function draw() {
    if (dock) dock.innerHTML = inner();
  }

  const onClick = e => {
    const el = e.target.closest?.('button[data-pilot]');
    if (!el || !dock?.contains(el)) return;
    e.stopPropagation();
    const act = el.dataset.pilot;
    if (act === 'publish') publish();
    else if (act === 'check') check(phase === 'conflict' ? 'conflict' : 'review');
    else if (act === 'retry') retry();
    else if (act === 'disconnect') end();
  };
  const onSubmit = e => {
    if (e.target.id !== 'corePilotPair') return;
    e.preventDefault(); e.stopPropagation();
    const field = e.target.elements.code, code = String(field.value || '').trim();
    field.value = '';
    pair(code);
  };
  const onVisible = () => { if (doc.visibilityState === 'visible') retry(); else schedule(); };

  return {
    start() {
      dock = doc.createElement('aside');
      dock.id = 'corePilot';
      dock.setAttribute('aria-label', 'Core pilot');
      dock.style.cssText = 'position:fixed;right:12px;bottom:84px;z-index:9999;max-width:300px;padding:10px 12px;border-radius:12px;' +
        'background:#10232e;color:#fff;font:13px/1.35 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35)';
      doc.body.append(dock);
      dock.addEventListener('click', onClick);
      dock.addEventListener('submit', onSubmit);
      doc.addEventListener('visibilitychange', onVisible);
      win.addEventListener('online', retry);
      draw();
    },
    stop() {
      stopped = true;
      pub?.disconnect(); pub = null; token = null;
      win.clearTimeout(timer);
      doc.removeEventListener('visibilitychange', onVisible);
      win.removeEventListener('online', retry);
      dock?.remove();
    },
    // Called from persist() with the copy that was actually saved.
    saved(copy) {
      if (phase === 'on' && pub) return send1(copy);
    },
    pair, publish, retry, check, disconnect: () => end(),
    get state() { return {phase, problem, warning, lastSent, offlineSince, waiting: !!pub?.waiting, conflict: !!pub?.conflict, preview}; }
  };
}
