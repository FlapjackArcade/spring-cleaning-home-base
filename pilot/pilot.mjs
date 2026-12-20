// Core 0.6 pilot · Home Base side (local development copy only).
// Home Base is the sole publisher. Opt-in: nothing pairs or sends until you
// paste a one-time code, and the first copy waits for you to check it. After
// that, each successful local save sends a schedule-only projection built by
// schedule.js (HBSchedule). Never the full state: no clients, notes, prices,
// cars or raw booking IDs. Local saving never depends on Core.
//
// What you checked is what goes. The check keeps the exact projection it showed.
// Before the first publish, and before publishing again after a competing
// revision, the projection is rebuilt from the latest saved schedule and compared
// with the checked one. Any meaningful change (a booking added, removed or moved,
// a start time added or removed, or a service average changed) needs a fresh
// check first, even when the counts stay the same.

export const RELAY = 'http://127.0.0.1:47831';
const CODE = /^[\w-]{1,64}\.[\w-]{1,64}$/;
const SHOW = 6;

// The parts of a projection that reach Morning Prep, in a stable order. The
// creation time is left out: it changes on every build.
export function projectionKey(envelope) {
  const {stats, bookings} = envelope.data;
  const s = stats.map(x => [x.service, x.minutes, x.count]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const b = bookings.map(x => [x.id, x.date, x.time, x.service]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  return JSON.stringify({s, b});
}

// What changed between the checked projection and a newer one, in plain words.
export function differences(before, after) {
  const old = new Map(before.bookings.map(b => [b.id, b])), out = [];
  let added = 0, moved = 0, lostTime = 0, gotTime = 0;
  for (const b of after.bookings) {
    const was = old.get(b.id);
    old.delete(b.id);
    if (!was) { added++; continue; }
    if (was.time && !b.time) lostTime++;
    else if (!was.time && b.time) gotTime++;
    else if (was.date !== b.date || was.time !== b.time || was.service !== b.service) moved++;
  }
  const n = (k, one, many) => k ? out.push(k + ' ' + (k === 1 ? one : many)) : 0;
  n(lostTime, 'booking lost its start time', 'bookings lost their start times');
  n(gotTime, 'booking got a start time', 'bookings got start times');
  n(moved, 'booking moved', 'bookings moved');
  n(added, 'new booking', 'new bookings');
  n(old.size, 'booking left the schedule', 'bookings left the schedule');
  const averages = stats => projectionKey({data: {stats, bookings: []}});
  if (averages(before.stats) !== averages(after.stats)) out.push('service averages changed');
  return out.length ? out.join(', ') : 'the schedule changed';
}

export function createPilot({win, host, sync, writer = win.HBSchedule, base = RELAY, send,
  retryEvery = 20000, now = () => Date.now(), saveWait = 3000}) {
  const doc = win.document;
  const fetcher = send || ((url, options) => win.fetch(url, options));
  let phase = 'off', token = null, pub = null, preview = null;
  // reviewed: the projection the person is looking at. outdated: why it no longer
  // matches the saved schedule (publishing then needs a fresh check).
  let reviewed = null, outdated = '', round = 0, publishing = false;
  let lastSent = 0, offlineSince = 0, problem = '', warning = '', timer = null, dock = null, stopped = false;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const at = ms => new Date(ms).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  const dayText = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'}); };
  const clock = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
  const pause = ms => new Promise(r => win.setTimeout(r, ms));
  const reviewing = () => phase === 'review' || phase === 'conflict';

  // Build what would be sent from a saved copy, without sending it.
  function project(state) {
    const {envelope, counts} = writer.build(state, {today: host.today(), version: host.version, now: 0});
    return {key: projectionKey(envelope), counts, stats: envelope.data.stats, bookings: envelope.data.bookings};
  }
  // A save scheduled a moment ago may not be on disk yet. Wait for it, briefly.
  async function settled() {
    for (let waited = 0; host.saving?.() && waited < saveWait; waited += 50) await pause(50);
    return !host.saving?.();
  }

  function schedule() {
    win.clearTimeout(timer);
    timer = null;
    if (!stopped && pub?.waiting && phase === 'on' && doc.visibilityState === 'visible') timer = win.setTimeout(retry, retryEvery);
  }
  function end(message) {
    pub?.disconnect();
    pub = null; token = null; preview = null; reviewed = null; outdated = ''; round++; offlineSince = 0; warning = '';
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
    phase = next; preview = null; reviewed = null; outdated = ''; warning = '';
    const mine = ++round;
    draw();
    try {
      if (!await settled()) throw Error('A change is still saving. Check again in a moment.');
      const state = await host.load();
      if (mine !== round) return;
      if (!state) throw Error('Nothing saved in Home Base yet.');
      reviewed = project(state);
      preview = reviewed.counts;
    } catch (e) { if (mine === round) warning = e.message; }
    if (mine === round) draw();
  }
  // Publish only the copy that was checked. Before the first copy goes, and before
  // publishing again after a competing revision, rebuild from the latest saved
  // schedule; if anything that would be sent differs, ask for a fresh check.
  async function publish() {
    if (!token || !reviewing() || publishing) return;
    if (!reviewed || outdated) return draw();
    publishing = true;
    const mine = round, checked = reviewed;
    try {
      if (!await settled()) { outdated = 'a change is still saving'; return; }
      const state = await host.load();
      if (mine !== round || !token || !reviewing() || reviewed !== checked) return;
      if (!state) { outdated = 'nothing is saved in Home Base'; return; }
      let latest;
      try { latest = project(state); } catch (e) { outdated = e.message.replace(/\.$/, ''); return; }
      if (latest.key !== checked.key) { outdated = differences(checked, latest); return; }
      // Same projection as checked. From here, each later save publishes itself.
      pub?.disconnect();
      pub = sync.publisher({base, token, send: fetcher, writer});
      phase = 'on'; problem = ''; reviewed = null;
      await send1(state);
    } finally { publishing = false; draw(); }
  }

  function rowsHTML(p) {
    const list = p.bookings.slice(0, SHOW).map(b => `<li>${esc(dayText(b.date))} · ${b.time ? esc(clock(b.time)) : '<b>no start time</b>'} · ${esc(b.service)}</li>`);
    if (p.bookings.length > SHOW) list.push(`<li>and ${p.bookings.length - SHOW} more</li>`);
    return list.length ? `<ul style="margin:4px 0;padding-left:18px">${list.join('')}</ul>` : '';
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
    if (reviewing()) {
      const c = preview, again = '<button type="button" data-pilot="check">Check again</button>';
      const top = (problem ? `<p role="alert">${esc(problem)}</p>` : '') + (warning ? `<p role="alert">${esc(warning)}</p>` : '');
      if (outdated) {
        return head + top + `<p role="alert" data-pilot-outdated>Home Base changed since this check (${esc(outdated)}). Nothing was sent. Check the new copy before it goes.</p>` +
          again + ' ' + close;
      }
      if (!c || !reviewed) return head + top + again + ' ' + close;
      return head + top + `<p>Check before the first copy goes: ${plural(c.bookings, 'upcoming booking')}${c.noTime ? ` (${c.noTime} with no start time)` : ''} and ${plural(c.services, 'service average')}. Only dates, times, service names and matching codes leave Home Base.</p>
${rowsHTML(reviewed)}${c.skipped ? `<p role="alert">${plural(c.skipped, 'booking')} can't be sent as is. Review ${c.skipped === 1 ? 'it' : 'them'} in Home Base.</p>` : ''}
<button type="button" data-pilot="publish"${publishing ? ' disabled' : ''}>Publish this copy</button> ` + close;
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
      // While a check is open, a save that changes what would be sent makes the check out of date.
      if (reviewing() && reviewed && !outdated) {
        try {
          const latest = project(copy);
          if (latest.key !== reviewed.key) { outdated = differences(reviewed, latest); draw(); }
        } catch (e) { outdated = e.message.replace(/\.$/, ''); draw(); }
      }
    },
    pair, publish, retry, check, disconnect: () => end(),
    get state() {
      return {phase, problem, warning, lastSent, offlineSince, waiting: !!pub?.waiting, conflict: !!pub?.conflict, preview,
        outdated, reviewed: reviewed ? {bookings: reviewed.bookings.map(b => ({...b})), counts: {...reviewed.counts}} : null};
    }
  };
}
