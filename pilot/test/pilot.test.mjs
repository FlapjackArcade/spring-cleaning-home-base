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
import {createPilot} from '../pilot.mjs';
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
const PRIVATE = /Sam Sample|555-0199|Sample Lane|Blue test car|gate code|fx_bk_|fx_client|"price"|150/;
const wait = ms => new Promise(r => setTimeout(r, ms));
const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const fingerprint = () => ['index.html', 'app.js', 'schedule.js', 'sw.js']
  .map(f => createHash('sha256').update(readFileSync(join(repo, f))).digest('hex')).join();

async function setup(t, {seed = fictional(), relayOff = false} = {}) {
  const db = openStore();
  let relay = await listen(db, {port: 0});
  const base = relay.origin, port = +new URL(base).port;
  if (relayOff) await relay.close();
  const calls = [];
  let loseNext = false;
  const as = origin => async (url, options) => {
    assert.equal(new URL(url).origin, base, 'only the loopback relay');
    calls.push({origin, method: options.method, url, body: options.body ?? '', auth: options.headers?.Authorization ?? ''});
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
    const pilot = createPilot({win: w, host: w.HomeBasePilotHost, sync, base, send: as(HB), retryEvery: 1e9});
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
    return {w, d, q, pilot, press, book, cancel, pair, publish, settle, saved, dock: () => q('#corePilot').textContent};
  };
  const received = async () => {
    const r = await fetch(base + '/v1/schedule', {headers: {origin: MP, authorization: 'Bearer ' + reader.token}});
    return r.status === 200 ? {tag: r.headers.get('etag'), text: await r.text()} : null;
  };
  t.after(async () => { await relay.close(); db.close(); });
  return {db, calls, open, received, base,
    lose() { loseNext = true; },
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
