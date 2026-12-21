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
//
// An approval belongs to one check. It ends when a newer save lands or is still
// being written, when a new check starts, or when the pairing ends, and it is
// asked about again after every wait, the last time right before the copy leaves.
// A check with skipped bookings can't be approved. Saves only start publishing
// themselves once Core has accepted a checked copy.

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
  n(Math.max(0, (after.counts?.skipped ?? 0) - (before.counts?.skipped ?? 0)), "booking can't be sent as is", "bookings can't be sent as is");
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
  let reviewed = null, outdated = '', round = 0, saves = 0;
  // flight: the one approved copy on its way, for the check it belongs to. unsure: Core may
  // have stored that copy, but its answer never arrived.
  let flight = null, unsure = false;
  let lastSent = 0, offlineSince = 0, problem = '', warning = '', timer = null, dock = null, look = null, stopped = false;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const at = ms => new Date(ms).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
  const dayText = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'}); };
  const clock = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
  const pause = ms => new Promise(r => win.setTimeout(r, ms));
  const reviewing = () => phase === 'review' || phase === 'conflict';
  const busy = () => flight?.round === round;

  // Build what would be sent from a saved copy, without sending it.
  function project(state) {
    const {envelope, counts} = writer.build(state, {today: host.today(), version: host.version, now: 0});
    return {key: projectionKey(envelope), counts, stats: envelope.data.stats, bookings: envelope.data.bookings};
  }
  // Why a saved copy no longer matches the check on screen, or '' while it still does.
  function drift(state) {
    if (!state) return 'nothing is saved in Home Base';
    try {
      const latest = project(state);
      return latest.key === reviewed.key && latest.counts.skipped === reviewed.counts.skipped ? '' : differences(reviewed, latest);
    } catch (e) { return e.message.replace(/\.$/, ''); }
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
  // first: a checked copy that Core has not accepted. Nothing waits or retries on its own then.
  function outcome(e, first = false) {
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
    if (!e.status && first) {
      unsure = true;
      problem = 'Core did not confirm this copy. Saved here, and nothing goes on its own yet. Publish it again when Core is back.';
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
    pub?.disconnect(); pub = null;
    phase = next; preview = null; reviewed = null; outdated = ''; warning = ''; unsure = false;
    const mine = ++round;
    draw();
    try {
      // Read again if a save landed, or started, while the saved schedule was being read.
      let state, seen;
      do {
        seen = saves;
        if (!await settled()) throw Error('A change is still saving. Check again in a moment.');
        state = await host.load();
        if (mine !== round) return;
      } while (seen !== saves || host.saving?.());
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
    if (!token || !reviewing() || busy()) return;
    if (!reviewed || outdated || reviewed.counts.skipped) return draw();
    const mine = flight = {round, wire: false, later: null}, checked = reviewed;
    let refused = false, accepted = false;
    const current = () => flight === mine && busy() && !!token && reviewing() && reviewed === checked && !outdated;
    // The latest saved schedule, or null once this approval no longer stands.
    const stands = async () => {
      const state = await Promise.resolve(host.load()).catch(() => null);
      if (!current()) return null;
      outdated = host.saving?.() ? 'a change is still saving' : drift(state);
      return outdated ? null : state;
    };
    // The adapter asks Core for its revision first, so read the saved schedule once more right
    // before the checked copy leaves, and let nothing but that copy through.
    const guarded = async (url, options) => {
      if (options.method === 'PUT' && !accepted) {
        const state = await stands();
        if (state && projectionKey(JSON.parse(options.body)) !== checked.key) outdated = 'the schedule changed';
        if (!state || outdated) { refused = true; throw Error('Not sent. The check is out of date.'); }
        mine.wire = true;
        draw();
      }
      return fetcher(url, options);
    };
    draw();
    try {
      if (!await settled()) { if (current()) outdated = 'a change is still saving'; return; }
      const state = await stands();
      if (!state) return;
      pub?.disconnect();
      const first = pub = sync.publisher({base, token, send: guarded, writer});
      warning = ''; unsure = false;
      try { await first.saved(state, {today: host.today(), version: host.version}); }
      catch (e) {
        first.disconnect();
        if (flight !== mine || !busy()) return;   // disconnected, or a new check started
        pub = null;
        if (!refused) outcome(e, true);
        return;
      }
      // Core accepted exactly what was checked. From here, each later save publishes itself,
      // starting with one that landed while the copy was already on its way.
      accepted = true;
      phase = 'on'; reviewed = null; outdated = '';
      outcome();
      if (mine.later) await send1(mine.later);
    } finally { if (flight === mine) flight = null; schedule(); draw(); }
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
      if (busy() && flight.wire) return head + '<p>Sending the copy you checked…</p>' + close;
      if (outdated) {
        return head + top + `<p role="alert" data-pilot-outdated>Home Base changed since this check (${esc(outdated)}). ${unsure ? 'It was not sent again.' : 'Nothing was sent.'} Check the new copy before it goes.</p>` +
          again + ' ' + close;
      }
      if (!c || !reviewed) return head + top + again + ' ' + close;
      return head + top + `<p>Check before the first copy goes: ${plural(c.bookings, 'upcoming booking')}${c.noTime ? ` (${c.noTime} with no start time)` : ''} and ${plural(c.services, 'service average')}. Only dates, times, service names and matching codes leave Home Base.</p>
${rowsHTML(reviewed)}${c.skipped ? `<p role="alert">Not sent: Review skipped bookings in Home Base. ${plural(c.skipped, 'booking')} can't be sent as is, so nothing goes until ${c.skipped === 1 ? 'it is' : 'they are'} fixed and you check again.</p>` : ''}
<button type="button" data-pilot="publish"${busy() || c.skipped ? ' disabled' : ''}>Publish this copy</button> ` + (c.skipped ? again + ' ' : '') + close;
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
      // The app's own button colors leave white text on white here, so give the card its own.
      look = doc.createElement('style');
      look.textContent = '#corePilot button{background:#fff;color:#10232e;border:0;border-radius:8px;padding:8px 12px;margin:6px 6px 0 0;font:600 13px/1.2 system-ui,sans-serif}' +
        '#corePilot button:disabled{opacity:.45}';
      doc.head.append(look);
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
      if (!dock) return;                 // never started: nothing was attached
      doc.removeEventListener('visibilitychange', onVisible);
      win.removeEventListener('online', retry);
      dock.remove(); look.remove();
    },
    // Called from persist() with the copy that was actually saved.
    saved(copy) {
      saves++;
      if (phase === 'on' && pub) return send1(copy);
      // While a check is open, a save that changes what would be sent makes the check out of date
      // for good: changing it back needs a fresh check too.
      if (!reviewing() || !reviewed) return;
      if (busy() && flight.wire) flight.later = copy;
      const why = drift(copy);
      if (why && why !== outdated) { outdated = why; draw(); }
    },
    pair, publish, retry, check, disconnect: () => end(),
    get state() {
      return {phase, problem, warning, lastSent, offlineSince, waiting: !!pub?.waiting, conflict: !!pub?.conflict, preview,
        outdated, reviewed: reviewed ? {bookings: reviewed.bookings.map(b => ({...b})), counts: {...reviewed.counts}} : null};
    }
  };
}
