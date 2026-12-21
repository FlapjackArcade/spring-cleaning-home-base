// Core 0.6 pilot rehearsal for Home Base's local development copy.
//   cd pilot && npm install && CORE_DIR=../../flapjack-core npm test
// Runs the real app files (with the pilot hooks applied in memory) in jsdom,
// against Core's real relay on an ephemeral loopback port, with an in-memory
// store and fictional records. Morning Prep's side is Core's pinned reader.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {files, coreAdapter} from '../serve.mjs';
import {createPilot, projectionKey, differences} from '../pilot.mjs';
import {fictional} from '../make-fixture.mjs';

const require = createRequire(import.meta.url);
const {JSDOM, VirtualConsole} = require('jsdom');
const CORE = process.env.CORE_DIR && resolve(process.env.CORE_DIR);
const skip = CORE ? false : 'Set CORE_DIR to a local flapjack-core checkout.';
let sync, listen, openStore, Reader, table;
if (CORE) {
  coreAdapter(CORE);
  sync = await import(pathToFileURL(join(CORE, 'browser/sync.mjs')));
  ({listen} = await import(pathToFileURL(join(CORE, 'src/server.mjs'))));
  ({openStore} = await import(pathToFileURL(join(CORE, 'src/store.mjs'))));
  Reader = createRequire(join(CORE, 'package.json'))('./reference/homebase.js');
  table = files(CORE);
}
const HB = 'http://127.0.0.1:49001', MP = 'http://127.0.0.1:49002';
const LSKEY = 'homebase-state';
// 150 is the fictional price; match it only as a whole number, never inside a matching code or a timestamp.
const PRIVATE = /Sam Sample|555-0199|Sample Lane|Blue test car|gate code|fx_bk_|fx_client|"price"|\b150\b/;
const wait = ms => new Promise(r => setTimeout(r, ms));
// A pause a test can wait for. It fails rather than hangs if the app never gets there.
const pausing = () => {
  const arrived = Promise.withResolvers(), open = Promise.withResolvers();
  const timer = setTimeout(() => { arrived.reject(Error('The pilot never reached the paused step.')); open.resolve(); }, 4000);
  arrived.promise.then(() => clearTimeout(timer), () => {});
  return {arrived, open, reached: arrived.promise, release: () => open.resolve()};
};
const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const fingerprint = () => ['index.html', 'app.js', 'schedule.js', 'sw.js']
  .map(f => createHash('sha256').update(readFileSync(join(repo, f))).digest('hex')).join();

async function setup(t, {seed = fictional(), relayOff = false} = {}) {
  const db = openStore();
  let relay = await listen(db, {port: 0});
  const base = relay.origin, port = +new URL(base).port;
  if (relayOff) await relay.close();
  const calls = [], f0 = {calls};
  let loseNext = false, gate = null;
  const as = origin => async (url, options) => {
    assert.equal(new URL(url).origin, base, 'only the loopback relay');
    calls.push({origin, method: options.method, url, body: options.body ?? '', auth: options.headers?.Authorization ?? ''});
    if (gate && origin === HB && options.method === gate.method) { const g = gate; gate = null; g.arrived.resolve(); await g.open.promise; }
    const res = await fetch(url, {...options, headers: {...options.headers, origin}});
    if (loseNext && options.method === 'PUT' && res.ok) { loseNext = false; throw new TypeError('lost acknowledgement'); }
    return res;
  };
  const reader = await sync.pair(base, db.invite('morning-prep', MP).code, as(MP)).catch(() => null);
  const open = async (storage = {[LSKEY]: JSON.stringify(seed)}) => {
    const errors = [], vc = new VirtualConsole();
    vc.on('jsdomError', e => errors.push(String(e)));
    const html = table.get('/index.html').toString();
    const dom = new JSDOM(html, {url: HB + '/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc});
    const w = dom.window;
    w.matchMedia = () => ({matches: false, addEventListener() {}, addListener() {}});
    w.HTMLElement.prototype.scrollIntoView = () => {};
    w.scrollTo = () => {};
    for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
    for (const m of html.matchAll(/<script src="([\w.-]+)"><\/script>/g)) w.eval(table.get('/' + m[1]).toString());
    for (let i = 0; i < 200 && !w.document.querySelector('.tabs a.on'); i++) await wait(5);
    // Lets a test pause the pilot's reads of the saved schedule after they have captured it.
    const real = w.HomeBasePilotHost;
    let slow = null, busySaving = false;
    const host = {...real, saving: () => busySaving || real.saving(), load: async () => {
      const state = await real.load();
      if (slow) { const g = slow; slow = null; g.arrived.resolve(); await g.open.promise; }
      return state;
    }};
    const pilot = createPilot({win: w, host, sync, base, send: as(HB), retryEvery: 1e9});
    let last = Promise.resolve();
    w.HomeBasePilot = Object.freeze({saved: c => (last = pilot.saved(c) || last)});
    pilot.start();
    t.after(() => { pilot.stop(); w.close(); assert.deepEqual(errors.filter(e => !/Not implemented/.test(e)), []); });
    const d = w.document, q = s => d.querySelector(s);
    const press = (attrs, inside = d.body) => {
      const b = d.createElement('button');
      Object.assign(b.dataset, attrs);
      inside.append(b); b.click(); b.remove();
    };
    // Local save, then the debounced persist(), then the pilot's send.
    const settle = async () => {
      const before = w.localStorage.getItem(LSKEY);
      for (let i = 0; i < 200 && w.localStorage.getItem(LSKEY) === before; i++) await wait(5);
      await wait(5); await last;
    };
    const form = () => q('#bookForm').elements;
    async function book({id, date, time, service}) {
      if (id) press({booking: id}); else press({act: 'newBooking'});
      await wait(5);
      if (date) form().date.value = date;
      if (time !== undefined) form().time.value = time;
      if (service) form().service.value = service;
      if (!id) { form().client.value = 'Sam Sample'; form().notes.value = 'Fictional gate code 0000'; form().price.value = '150'; }
      q('#bookForm').requestSubmit();
      await settle();
    }
    async function cancel(id) {
      press({booking: id}); await wait(5);
      q('#bookForm [data-act="cancelBooking"]').click(); await wait(5);
      q('#confirmYes').click();
      await settle();
    }
    async function pair(role = 'homebase') {
      const f = q('#corePilotPair');
      f.elements.code.value = db.invite(role, HB).code;
      f.requestSubmit();
      for (let i = 0; i < 100 && pilot.state.phase !== 'review'; i++) await wait(5);
      for (let i = 0; i < 100 && !pilot.state.preview && !pilot.state.warning; i++) await wait(5);
    }
    async function publish() {
      const sent = pilot.state.lastSent;
      q('#corePilot [data-pilot="publish"]').click();
      for (let i = 0; i < 300; i++) {
        const st = pilot.state;
        if (st.phase !== 'review' && st.phase !== 'conflict' && (st.lastSent !== sent || st.warning || st.problem)) break;
        await wait(5);
      }
    }
    const saved = () => JSON.parse(w.localStorage.getItem(LSKEY));
    // Check again from the dock, then wait for the fresh check.
    async function recheck() {
      q('#corePilot [data-pilot="check"]').click();
      for (let i = 0; i < 200 && !pilot.state.reviewed && !pilot.state.warning; i++) await wait(5);
    }
    const puts = () => f0.calls.filter(c => c.method === 'PUT').length;
    const pauseRead = () => { const g = slow = pausing(); return g; };
    return {pauseRead, stillSaving(v) { busySaving = v; }, w, d, q, pilot, press, book, cancel, pair, publish, recheck, puts, settle, saved, form,
      dock: () => q('#corePilot').textContent.replace(/\s+/g, ' ')};
  };
  const received = async () => {
    const r = await fetch(base + '/v1/schedule', {headers: {origin: MP, authorization: 'Bearer ' + reader.token}});
    return r.status === 200 ? {tag: r.headers.get('etag'), text: await r.text()} : null;
  };
  t.after(async () => { await relay.close(); db.close(); });
  return {db, calls, open, received, base,
    lose() { loseNext = true; },
    // Hold Home Base's next request of this kind until release().
    pause(method) { const g = gate = {method, ...pausing()}; return g; },
    // Another writer with the same pairing reaches Core first.
    async compete(time) {
      const auth = calls.find(c => c.method === 'PUT').auth, other = fictional();
      other.bookings[0].time = time;
      const Writer = createRequire(join(CORE, 'package.json'))('./reference/schedule.js');
      const res = await fetch(base + '/v1/schedule', {method: 'PUT', body: Writer.build(other, {today: day(0), version: '1.18.0', now: Date.now()}).text,
        headers: {origin: HB, 'content-type': 'application/json', authorization: auth, 'if-match': (await received()).tag}});
      assert.equal(res.status, 204);
    },
    async stopRelay() { await relay.close(); }, async startRelay() { relay = await listen(db, {port}); }};
}
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const token = raw => Reader.token(raw);
const rows = text => Reader.parse(text).bookings.map(b => [b.id, b.date, b.time, b.service].join(' '));

test('off by default: saving works and nothing is sent', {skip}, async t => {
  const before = fingerprint();
  const f = await setup(t), a = await f.open();
  assert.match(a.dock(), /Off\. Optional/);
  await a.book({id: 'fx_bk_1', time: '10:30'});
  assert.equal(a.saved().bookings.find(b => b.id === 'fx_bk_1').time, '10:30');
  assert.equal(f.calls.filter(c => c.origin === HB).length, 0);
  assert.equal(await f.received(), null);
  assert.equal(fingerprint(), before, 'published app files untouched');
});

test('pair, check, publish; then each save sends only the schedule projection', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  assert.match(a.dock(), /3 upcoming bookings \(1 with no start time\) and 2 service averages/);
  assert.equal(f.calls.filter(c => c.method === 'PUT').length, 0, 'nothing sent before the first check');
  await a.publish();
  let got = await f.received();
  assert.deepEqual(rows(got.text), [
    `${token('fx_bk_1')} ${day(2)} 09:00 Full Detail`, `${token('fx_bk_2')} ${day(3)}  Interior Refresh`,
    `${token('fx_bk_3')} ${day(5)} 13:30 Exterior Wash & Seal`]);
  // Normal save of a new booking, then a time change, a TBD and a cancellation.
  await a.book({date: day(4), time: '08:00', service: 'svc_full'});
  const fresh = a.saved().bookings.find(b => !b.id.startsWith('fx_'));
  got = await f.received();
  assert.ok(rows(got.text).includes(`${token(fresh.id)} ${day(4)} 08:00 Full Detail`));
  await a.book({id: 'fx_bk_1', time: '16:00'});
  got = await f.received();
  assert.ok(rows(got.text).includes(`${token('fx_bk_1')} ${day(2)} 16:00 Full Detail`), 'moved, same matching code');
  await a.book({id: 'fx_bk_3', time: ''});
  got = await f.received();
  assert.ok(rows(got.text).includes(`${token('fx_bk_3')} ${day(5)}  Exterior Wash & Seal`), 'TBD');
  await a.cancel('fx_bk_2');
  got = await f.received();
  assert.ok(!got.text.includes(token('fx_bk_2')), 'cancelled booking leaves the projection');
  assert.equal(JSON.parse(got.text).source.version, '1.18.0');
  assert.match(a.dock(), /Sent /);
  for (const c of f.calls) {
    assert.doesNotMatch(c.body, PRIVATE); assert.doesNotMatch(c.url, /[?#]/);
    if (c.auth) assert.ok(!c.body.includes(c.auth.slice(7)) && !a.w.localStorage.getItem(LSKEY).includes(c.auth.slice(7)), 'token stays in memory');
  }
  for (const c of f.calls.filter(x => x.method === 'PUT')) assert.deepEqual(Object.keys(JSON.parse(c.body).data), ['stats', 'bookings']);
});

test('offline edits keep saving locally, and only the newest copy goes on reconnect', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair(); await a.publish();
  await f.stopRelay();
  await a.book({id: 'fx_bk_1', time: '11:00'});
  await a.book({id: 'fx_bk_1', time: '12:00'});
  assert.equal(a.saved().bookings.find(b => b.id === 'fx_bk_1').time, '12:00');
  assert.match(a.dock(), /Offline since .* newest copy waiting/);
  const puts = f.calls.filter(c => c.method === 'PUT').length;
  await f.startRelay();
  a.w.dispatchEvent(new a.w.Event('online'));
  for (let i = 0; i < 100 && a.pilot.state.waiting; i++) await wait(5);
  const sent = f.calls.filter(c => c.method === 'PUT').slice(puts);
  assert.equal(sent.filter(c => c.body.includes('"11:00"')).length, 0, 'the superseded copy never went');
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 12:00 Full Detail`));
  assert.match(a.dock(), /Sent /);
});

test('duplicate delivery: a lost acknowledgement is replayed without a conflict', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair(); await a.publish();
  f.lose();
  await a.book({id: 'fx_bk_1', time: '10:00'});     // stored, but the answer is lost
  assert.equal(a.pilot.state.waiting, true);
  const first = (await f.received()).tag;
  await a.book({id: 'fx_bk_1', time: '10:15'});     // replays the stored body, then sends the new one
  assert.equal(a.pilot.state.conflict, false);
  assert.equal(a.pilot.state.waiting, false);
  const got = await f.received();
  assert.notEqual(got.tag, first);
  assert.ok(rows(got.text).includes(`${token('fx_bk_1')} ${day(2)} 10:15 Full Detail`));
  await a.pilot.retry();                             // nothing waiting: no extra request
  assert.equal((await f.received()).tag, got.tag);
});

test('a competing revision stops sending until Home Base is checked and published again', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair(); await a.publish();
  // Another writer with the same pairing (say a second window) reaches Core first.
  const auth = f.calls.find(c => c.method === 'PUT').auth;
  const other = fictional(); other.bookings[0].time = '07:00';
  const Writer = createRequire(join(CORE, 'package.json'))('./reference/schedule.js');
  const text = Writer.build(other, {today: day(0), version: '1.18.0', now: Date.now()}).text;
  const res = await fetch(f.base + '/v1/schedule', {method: 'PUT', body: text,
    headers: {origin: HB, 'content-type': 'application/json', authorization: auth, 'if-match': (await f.received()).tag}});
  assert.equal(res.status, 204);
  await a.book({id: 'fx_bk_1', time: '09:30'});
  assert.equal(a.pilot.state.phase, 'conflict');
  assert.match(a.dock(), /Another version reached Core\. Check Home Base, then publish again/);
  assert.match(a.dock(), /Check before the first copy goes/);
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 07:00 Full Detail`), 'no silent replacement');
  await a.book({id: 'fx_bk_1', time: '09:45'});      // still saving locally, still not sending
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 07:00 Full Detail`));
  // The 9:45 edit came after the conflict check, so that check no longer matches the saved schedule.
  assert.match(a.dock(), /Home Base changed since this check \(1 booking moved\)\. Nothing was sent/);
  assert.equal(a.q('#corePilot [data-pilot="publish"]'), null, 'no publish button on an out-of-date check');
  const puts = f.calls.filter(c => c.method === 'PUT').length;
  await a.pilot.publish();
  assert.equal(f.calls.filter(c => c.method === 'PUT').length, puts, 'an out-of-date check never publishes');
  await a.recheck();
  assert.match(a.dock(), /9:45 AM · Full Detail/);
  await a.publish();                                  // the explicit choice after checking
  assert.equal(a.pilot.state.phase, 'on');
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 09:45 Full Detail`));
});

test('incomplete projections are skipped with a warning and never sent; local saving continues', {skip}, async t => {
  const seed = fictional();
  seed.bookings.push({id: '', date: day(6), time: '10:00', serviceId: 'svc_full', status: 'booked', client: 'Sam Sample'});
  const f = await setup(t, {seed}), a = await f.open();
  await a.pair();
  assert.match(a.dock(), /Check before the first copy goes/);
  await a.publish();
  assert.match(a.dock(), /Not sent: Review skipped bookings in Home Base/);
  assert.equal(await f.received(), null);
  await a.book({id: 'fx_bk_1', time: '14:00'});
  assert.equal(a.saved().bookings.find(b => b.id === 'fx_bk_1').time, '14:00');
  assert.equal(await f.received(), null);
});

test('revocation ends the pairing; saving continues and the dock asks to pair again', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair(); await a.publish();
  const [writer] = f.db.list().filter(x => x.role === 'homebase');
  f.db.revoke(writer.id);
  await a.book({id: 'fx_bk_1', time: '15:00'});
  assert.equal(a.pilot.state.phase, 'ended');
  assert.match(a.dock(), /Pair again/);
  assert.equal(a.saved().bookings.find(b => b.id === 'fx_bk_1').time, '15:00');
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 09:00 Full Detail`), 'Core keeps the last copy');
});

test('a closed tab: a new pairing rebuilds from the last saved state, including unsent edits', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair(); await a.publish();
  await f.stopRelay();
  await a.book({id: 'fx_bk_1', time: '17:45'});      // saved here, never sent
  const storage = {[LSKEY]: a.w.localStorage.getItem(LSKEY)};
  a.pilot.stop();                                    // the tab closes; its token and queue are gone
  await f.startRelay();
  const [old] = f.db.list().filter(x => x.role === 'homebase');
  assert.throws(() => f.db.invite('homebase', HB), /Revoke the existing Home Base pairing/);
  f.db.revoke(old.id);
  const b = await f.open(storage);
  await b.pair(); await b.publish();
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 17:45 Full Detail`));
});

// Reported Dec 20: the check showed one missing time, an edit removed a second one,
// and Publish sent the edited copy (two missing times) without a fresh check.
test('what was checked is what goes: an edit after the check needs a fresh check before the first copy', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  assert.match(a.dock(), /3 upcoming bookings \(1 with no start time\)/);
  assert.match(a.dock(), /no start time · Interior Refresh/);
  await a.book({id: 'fx_bk_1', time: ''});           // a second booking loses its time
  assert.match(a.dock(), /Home Base changed since this check \(1 booking lost its start time\)\. Nothing was sent/);
  assert.equal(a.q('#corePilot [data-pilot="publish"]'), null);
  await a.pilot.publish();                            // even a direct call refuses
  assert.equal(a.puts(), 0);
  assert.equal(await f.received(), null);
  await a.recheck();
  assert.match(a.dock(), /3 upcoming bookings \(2 with no start time\)/);
  await a.publish();
  assert.equal(a.puts(), 1);
  assert.deepEqual(rows((await f.received()).text).filter(r => / {2}/.test(r)).length, 2, 'exactly the checked copy, two with no time');
});

test('a same-count time move still needs a fresh check', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  const before = a.pilot.state.preview;
  await a.book({id: 'fx_bk_3', time: '15:00'});      // 1:30 PM to 3 PM; every count stays the same
  assert.deepEqual(a.pilot.state.preview, before, 'the counts alone would not show it');
  assert.match(a.dock(), /Home Base changed since this check \(1 booking moved\)/);
  await a.pilot.publish();
  assert.equal(a.puts(), 0);
  await a.recheck();
  assert.match(a.dock(), /3:00 PM · Exterior Wash & Seal/);
  await a.publish();
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_3')} ${day(5)} 15:00 Exterior Wash & Seal`));
});

test('the latest saved schedule wins: a save from another window is caught at publish time', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  // Another window saves without this tab hearing about it.
  const other = a.saved(); other.bookings.find(b => b.id === 'fx_bk_1').time = '07:15';
  a.w.localStorage.setItem(LSKEY, JSON.stringify(other));
  assert.equal(a.pilot.state.outdated, '');
  await a.pilot.publish();
  assert.equal(a.puts(), 0, 'compared with the saved schedule, not the check');
  assert.match(a.dock(), /Home Base changed since this check \(1 booking moved\)/);
  await a.recheck(); await a.publish();
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 07:15 Full Detail`));
});

test('publish waits for a save that is still being written, then asks for a fresh check', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  a.press({booking: 'fx_bk_1'}); await wait(5);
  a.form().time.value = '11:15';
  a.q('#bookForm').requestSubmit();                   // persist() waits 150 ms before writing
  assert.equal(a.w.HomeBasePilotHost.saving(), true);
  const tapped = a.pilot.publish();                    // tapped in the gap
  await tapped; await a.settle();
  assert.equal(a.puts(), 0, 'neither the old copy nor the unchecked edit went');
  assert.equal(a.pilot.state.phase, 'review');
  assert.match(a.dock(), /Home Base changed since this check \(1 booking moved\)/);
  await a.book({id: 'fx_bk_2', time: '12:00'});        // later saves still never send while checking
  assert.equal(a.puts(), 0);
});

test('after a competing revision, a save from another window is caught before publishing again', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair(); await a.publish();
  const auth = f.calls.find(c => c.method === 'PUT').auth;
  const Writer = createRequire(join(CORE, 'package.json'))('./reference/schedule.js');
  const competing = fictional(); competing.bookings[0].time = '07:00';
  await fetch(f.base + '/v1/schedule', {method: 'PUT', body: Writer.build(competing, {today: day(0), version: '1.18.0', now: Date.now()}).text,
    headers: {origin: HB, 'content-type': 'application/json', authorization: auth, 'if-match': (await f.received()).tag}});
  await a.book({id: 'fx_bk_1', time: '09:30'});
  assert.equal(a.pilot.state.phase, 'conflict');
  for (let i = 0; i < 100 && !a.pilot.state.reviewed; i++) await wait(5);
  const other = a.saved(); other.bookings.find(b => b.id === 'fx_bk_3').time = '';
  a.w.localStorage.setItem(LSKEY, JSON.stringify(other));
  const puts = a.puts();
  await a.pilot.publish();
  assert.equal(a.puts(), puts);
  assert.match(a.dock(), /1 booking lost its start time/);
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 07:00 Full Detail`), 'the competing copy stays');
});

// Cycle 02. A first check with a skipped booking used to switch automatic publishing on when
// Publish was tapped. Repairing the booking then sent a schedule nobody had checked.
test('a check with a skipped booking can\'t be published, and repairing it needs a fresh check', {skip}, async t => {
  const seed = fictional();
  seed.bookings[2].date = '2027-02-30';               // not a real day, so the writer skips it
  const f = await setup(t, {seed}), a = await f.open();
  await a.pair();
  assert.deepEqual([a.pilot.state.preview.bookings, a.pilot.state.preview.skipped], [2, 1]);
  assert.match(a.dock(), /1 booking can't be sent as is, so nothing goes until it is fixed and you check again/);
  assert.equal(a.q('#corePilot [data-pilot="publish"]').disabled, true);
  await a.pilot.publish();                             // even a direct call refuses
  assert.equal(a.pilot.state.phase, 'review', 'automatic publishing stays off');
  await a.book({id: 'fx_bk_3', date: day(5), time: '18:00'});
  assert.equal(a.puts(), 0, 'the repair is not an approval');
  assert.equal(a.pilot.state.phase, 'review');
  assert.match(a.dock(), /Home Base changed since this check \(1 new booking\)\. Nothing was sent/);
  assert.equal(a.q('#corePilot [data-pilot="publish"]'), null);
  await a.pilot.publish();
  await a.book({id: 'fx_bk_1', time: '10:00'});
  assert.equal(await f.received(), null, 'later saves stay here too');
  await a.recheck();
  assert.match(a.dock(), /3 upcoming bookings .*6:00 PM · Exterior Wash & Seal/);
  await a.publish();
  assert.equal(a.pilot.state.phase, 'on');
  assert.equal(a.puts(), 1);
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_3')} ${day(5)} 18:00 Exterior Wash & Seal`));
  await a.book({id: 'fx_bk_1', time: '11:00'});        // the ordinary approved flow
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 11:00 Full Detail`));
});

test('a booking that stops being sendable after the check ends the approval', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  const other = a.saved();                             // another window adds a row the writer has to skip
  other.bookings.push({...other.bookings[0], id: 'fx_bk_9', date: '2027-02-30'});
  a.w.localStorage.setItem(LSKEY, JSON.stringify(other));
  await a.pilot.publish();
  assert.equal(a.puts(), 0, 'the rows that would go are the same, but the copy is now incomplete');
  assert.match(a.dock(), /changed since this check \(1 booking can't be sent as is\)/);
  await a.recheck();
  assert.equal(a.q('#corePilot [data-pilot="publish"]').disabled, true);
});

test('after a competing revision, a skipped booking blocks publishing until it is fixed and checked', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair(); await a.publish();
  await f.compete('07:00');
  await a.book({id: 'fx_bk_1', time: '09:30'});
  assert.equal(a.pilot.state.phase, 'conflict');
  const broken = a.saved(), good = broken.bookings.find(b => b.id === 'fx_bk_3').date;
  broken.bookings.find(b => b.id === 'fx_bk_3').date = '2027-02-30';
  a.w.localStorage.setItem(LSKEY, JSON.stringify(broken));
  await a.pilot.check('conflict');
  const puts = a.puts();
  assert.equal(a.pilot.state.preview.skipped, 1);
  await a.pilot.publish();
  broken.bookings.find(b => b.id === 'fx_bk_3').date = good;
  a.w.localStorage.setItem(LSKEY, JSON.stringify(broken));
  await a.pilot.saved(broken);                         // the repair is saved
  await a.pilot.publish();
  assert.equal(a.puts(), puts, 'nothing replaced the competing copy');
  assert.equal(a.pilot.state.phase, 'conflict');
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 07:00 Full Detail`));
  await a.recheck(); await a.publish();
  assert.equal(a.pilot.state.phase, 'on');
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 09:30 Full Detail`));
});

// Cycle 02. The last read before sending had already captured 9 AM when a move to 6 PM was
// saved. The old copy still went, for a first publish and after a competing revision.
for (const conflict of [false, true]) {
  const when = conflict ? 'after a competing revision' : 'on the first publish';
  const ready = async t => {
    const f = await setup(t), a = await f.open();
    await a.pair();
    if (conflict) {
      await a.publish(); await f.compete('07:00');
      await a.book({id: 'fx_bk_1', time: '09:00'});
      for (let i = 0; i < 100 && !a.pilot.state.reviewed; i++) await wait(5);
    }
    const phase = conflict ? 'conflict' : 'review';
    assert.equal(a.pilot.state.phase, phase);
    const puts = a.puts(), tag = (await f.received())?.tag;
    const nothingSent = async () => {
      assert.equal(a.puts(), puts, 'nothing sent');
      assert.equal(a.pilot.state.phase, phase, 'a fresh check is needed');
      assert.equal((await f.received())?.tag, tag, 'Core is unchanged');
    };
    const freshCheckSends = async time => {
      await a.recheck(); await a.publish();
      assert.equal(a.pilot.state.phase, 'on');
      assert.equal(a.puts(), puts + 1);
      assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} ${time} Full Detail`));
    };
    return {f, a, nothingSent, freshCheckSends};
  };

  test('a save during the final read ends the approval ' + when, {skip}, async t => {
    const {a, nothingSent, freshCheckSends} = await ready(t);
    const read = a.pauseRead(), sending = a.pilot.publish();
    await read.reached;                                // holds 9:00
    await a.book({id: 'fx_bk_1', time: '18:00'});
    read.release(); await sending;
    await nothingSent();
    assert.match(a.dock(), /changed since this check \(1 booking moved\)\. Nothing was sent/);
    await a.book({id: 'fx_bk_1', time: '09:00'});      // moving it back does not revive the approval
    await a.pilot.publish();
    await nothingSent();
    await a.book({id: 'fx_bk_1', time: '18:00'});
    await freshCheckSends('18:00');
  });

  test('a save still being written during the final read ends the approval ' + when, {skip}, async t => {
    const {a, nothingSent, freshCheckSends} = await ready(t);
    const read = a.pauseRead(), sending = a.pilot.publish();
    await read.reached;
    a.stillSaving(true);                               // tapped Save; nothing is on disk yet
    read.release(); await sending;
    await nothingSent();
    assert.match(a.dock(), /changed since this check \(a change is still saving\)/);
    a.stillSaving(false);
    await a.book({id: 'fx_bk_1', time: '18:00'});
    await nothingSent();
    await freshCheckSends('18:00');
  });

  test('a save while Core is asked for its revision ends the approval ' + when, {skip}, async t => {
    const {f, a, nothingSent, freshCheckSends} = await ready(t);
    const head = f.pause('HEAD'), sending = a.pilot.publish();
    await head.reached;                                // the saved schedule was already compared
    await a.book({id: 'fx_bk_1', time: '18:00'});
    head.release(); await sending;
    await nothingSent();
    await freshCheckSends('18:00');
  });

  test('another window saving while Core is asked for its revision is caught ' + when, {skip}, async t => {
    const {f, a, nothingSent, freshCheckSends} = await ready(t);
    const head = f.pause('HEAD'), sending = a.pilot.publish();
    await head.reached;
    const other = a.saved(); other.bookings.find(b => b.id === 'fx_bk_1').time = '18:00';
    a.w.localStorage.setItem(LSKEY, JSON.stringify(other));
    head.release(); await sending;
    await nothingSent();
    await freshCheckSends('18:00');
  });

  test('Check again or Disconnect during the final read ends that approval for good ' + when, {skip}, async t => {
    const {a, nothingSent} = await ready(t);
    const read = a.pauseRead(), sending = a.pilot.publish();
    await read.reached;
    await a.pilot.check(a.pilot.state.phase);           // a new check, same schedule
    read.release(); await sending;
    await nothingSent();
    assert.ok(a.pilot.state.reviewed, 'the new check waits for its own tap');
    const again = a.pauseRead(), second = a.pilot.publish();
    await again.reached;
    a.pilot.disconnect();
    const puts = a.puts();
    again.release(); await second;
    assert.equal(a.puts(), puts);
    assert.equal(a.pilot.state.phase, 'off');
  });
}

test('a check that was reading while a save landed shows the newer schedule', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  const read = a.pauseRead(), checking = a.pilot.check();
  await read.reached;                                  // holds 9:00
  await a.book({id: 'fx_bk_1', time: '18:00'});
  read.release(); await checking;
  assert.match(a.dock(), /6:00 PM · Full Detail/);
  assert.equal(a.puts(), 0);
});

test('automatic publishing starts only after Core accepts a checked copy', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  await f.stopRelay();
  await a.pilot.publish();                             // approved, but Core can't be reached
  assert.equal(a.pilot.state.phase, 'review');
  assert.equal(a.pilot.state.waiting, false, 'nothing is queued');
  assert.match(a.dock(), /Core did not confirm this copy.*Publish it again when Core is back/);
  await a.book({id: 'fx_bk_1', time: '18:00'});
  await f.startRelay();
  a.w.dispatchEvent(new a.w.Event('online'));
  await wait(50);
  assert.equal(await f.received(), null, 'neither the old copy nor the unchecked edit went by itself');
  assert.match(a.dock(), /Home Base changed since this check \(1 booking moved\)/);
  await a.recheck(); await a.publish();
  assert.equal(a.pilot.state.phase, 'on');
  assert.ok(rows((await f.received()).text).includes(`${token('fx_bk_1')} ${day(2)} 18:00 Full Detail`));
});

test('a save made while the approved copy is on its way follows it as an ordinary save', {skip}, async t => {
  const f = await setup(t), a = await f.open();
  await a.pair();
  const put = f.pause('PUT'), sending = a.pilot.publish();
  await put.reached;                                   // already on the wire
  assert.match(a.dock(), /Sending the copy you checked/);
  await a.book({id: 'fx_bk_1', time: '18:00'});
  put.release(); await sending;
  assert.equal(a.pilot.state.phase, 'on');
  const sent = f.calls.filter(c => c.method === 'PUT').map(c => JSON.parse(c.body).data.bookings.find(b => b.id === token('fx_bk_1')).time);
  assert.deepEqual(sent, ['09:00', '18:00'], 'the checked copy first, then the newer save');
  assert.equal(a.pilot.state.outdated, '');
});

test('the development copy never registers a service worker', {skip}, async t => {
  const boot = async (appJs) => {
    const html = table.get('/index.html').toString();
    const w = new JSDOM(html, {url: HB + '/', runScripts: 'outside-only', pretendToBeVisual: true}).window;
    w.matchMedia = () => ({matches: false, addEventListener() {}, addListener() {}});
    w.HTMLElement.prototype.scrollIntoView = () => {}; w.scrollTo = () => {};
    const registered = [];
    Object.defineProperty(w.navigator, 'serviceWorker', {configurable: true, value: {
      register: url => { registered.push(url); return new Promise(() => {}); },
      getRegistration: async () => undefined, getRegistrations: async () => [], addEventListener() {}, controller: null}});
    w.localStorage.setItem(LSKEY, JSON.stringify(fictional()));
    for (const m of html.matchAll(/<script src="([\w.-]+)"><\/script>/g)) w.eval(m[1] === 'app.js' ? appJs : table.get('/' + m[1]).toString());
    for (let i = 0; i < 200 && !w.document.querySelector('.tabs a.on'); i++) await wait(5);
    await wait(50);
    t.after(() => w.close());
    return registered;
  };
  assert.deepEqual(await boot(table.get('/app.js').toString()), [], 'the pilot copy');
  assert.deepEqual(await boot(readFileSync(join(repo, 'app.js'), 'utf8')), ['sw.js'], 'control: the published app still registers');
  assert.equal(table.has('/sw.js'), false);
});

test('projectionKey ignores creation time and order; differences() names what changed', () => {
  const env = (bookings, stats = [{service: 'A', minutes: 60, count: 2}]) => ({createdAt: String(Math.random()), data: {stats, bookings}});
  const one = [{id: 'x', date: '2026-12-22', time: '09:00', service: 'A'}, {id: 'y', date: '2026-12-23', time: '', service: 'A'}];
  assert.equal(projectionKey(env(one)), projectionKey(env([...one].reverse())));
  const moved = [{...one[0], time: '10:00'}, one[1]];
  assert.notEqual(projectionKey(env(one)), projectionKey(env(moved)), 'same counts, different time');
  const p = b => ({bookings: b, stats: [{service: 'A', minutes: 60, count: 2}]});
  assert.equal(differences(p(one), p(moved)), '1 booking moved');
  assert.equal(differences(p(one), p([{...one[0], time: ''}, one[1]])), '1 booking lost its start time');
  assert.equal(differences(p(one), p([one[0]])), '1 booking left the schedule');
  assert.equal(differences(p(one), {bookings: one, stats: [{service: 'A', minutes: 75, count: 3}]}), 'service averages changed');
});
