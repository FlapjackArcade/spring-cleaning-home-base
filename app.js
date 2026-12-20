/* Spring Cleaning home base. Everything is stored on this phone (IndexedDB, with localStorage as a fallback). */
{
const VERSION = '1.18.0';
const SIZES = [['sedan', 'Sedan'], ['two', '2-row SUV/truck'], ['three', '3-row']];
const METHODS = ['Cash', 'Card', 'Zelle', 'Venmo', 'Cash App', 'Square', 'Check', 'Other'];
const DEFAULT_SERVICES = [
  ['Interior Refresh', 129, 149, 169], ['Exterior Wash & Seal', 69, 84, 99],
  ['Interior Deep Clean', 189, null, null], ['Full Detail', 189, null, null], ['Signature', 279, null, null],
  ['Maintenance (biweekly)', 89, null, null], ['Maintenance (monthly)', 119, null, null], ['Other', null, null, null]
];
const DEFAULT_ADDONS = [
  ['Headlights', 75], ['Engine bay', 59], ['Clay + sealant', 45], ['Leather', 35], ['Enzyme odor', 35],
  ['Trim', 30], ['Pet hair', 25], ['Heavy soil', 25], ['Travel 10-20 mi', 15], ['Travel 20-30 mi', 25]
];
const EXP_CATS = ['Supplies', 'Gas', 'Equipment', 'Fees', 'Other'];
const PLANS = { '14': 'Every 2 weeks', '21': 'Every 3 weeks', '30': 'Every month', '60': 'Every 2 months' };
const PLAN_SHORT = { '14': '2 wk', '21': '3 wk', '30': 'Monthly', '60': '2 mo' };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();

function freshState() {
  return {
    v: 6, jobs: [], savings: [], clients: [], docs: [], bookings: [], expenses: [], checks: [], supplies: [], drives: [], taxSet: [],
    settings: {
      goal: 500, weekStart: 1, lastBackup: null, remindDays: 3, nextInvoice: 1001, nextQuote: 1001, biz: { ...BIZ_DEFAULT }, shortcuts: ['savings', 'shopping', 'upcoming', 'quote'], taxPct: 25, mileRates: {},
      services: DEFAULT_SERVICES.map(([name, a, b, c]) => ({ id: uid(), name, prices: { sedan: a, two: b, three: c } })),
      addons: DEFAULT_ADDONS.map(([name, price]) => ({ id: uid(), name, price }))
    }
  };
}

/* ---------- storage ---------- */
const DB = 'homebase', STORE = 'kv', KEY = 'state', LSKEY = 'homebase-state';
function idb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function load() {
  try {
    const db = await idb();
    const val = await new Promise((res, rej) => {
      const t = db.transaction(STORE).objectStore(STORE).get(KEY);
      t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error);
    });
    if (val) return val;
  } catch (e) {}
  try { const s = localStorage.getItem(LSKEY); if (s) return JSON.parse(s); } catch (e) {}
  return null;
}
let saveTimer = null, storeOk = true;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const copy = JSON.parse(JSON.stringify(S));
    let ok = false;
    try {
      const db = await idb();
      await new Promise((res, rej) => {
        const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(copy, KEY);
        t.oncomplete = res; t.onerror = () => rej(t.error);
      });
      ok = true;
    } catch (e) {}
    try { localStorage.setItem(LSKEY, JSON.stringify(copy)); ok = true; } catch (e) {}
    if (!ok && storeOk) toast('This phone isn\'t letting the app save. Save a backup file to be safe.');
    storeOk = ok;
  }, 150);
}

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };
const r2 = n => Math.round(n * 100) / 100;
const money = n => '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
function today() { const d = new Date(); return ymd(d); }
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function weekStartOf(d) { const x = new Date(d); const diff = (x.getDay() - S.settings.weekStart + 7) % 7; x.setDate(x.getDate() - diff); x.setHours(0, 0, 0, 0); return x; }
const monthKey = s => s.slice(0, 7);
const monthName = (k, short) => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-US', short ? { month: 'short' } : { month: 'long', year: 'numeric' }); };
const shortDate = s => parse(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const total = j => r2((j.amount || 0) + (j.tip || 0));
const moneyS = n => n < 0 ? '−' + money(-n) : money(n);
function expBetween(a, b) { return S.expenses.filter(x => { const d = parse(x.date); return d >= a && d < b; }); }
function keptBetween(a, b) { return r2(sum(jobsBetween(a, b), total) - sum(expBetween(a, b), x => x.amount || 0)); }
const sum = (arr, f) => r2(arr.reduce((a, x) => a + f(x), 0));
const sizeName = k => (SIZES.find(s => s[0] === k) || [, ''])[1];
const svcName = id => (S.settings.services.find(s => s.id === id) || {}).name || '';
const jobService = j => j.serviceName || svcName(j.serviceId) || 'Job';

let S = null, view = 'home', period = 'week', editingJob = null, editingSave = null, editingClient = null;
const VIEWS = ['home', 'jobs', 'clients', 'docs', 'money', 'stock', 'more'];

/* ---------- clients ---------- */
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const clientById = id => S.clients.find(c => c.id === id);
const clientByName = n => { const k = norm(n); return k ? S.clients.find(c => norm(c.name) === k) : null; };
function addCar(c, desc, size) {
  const d = String(desc || '').trim(); if (!d) return;
  const have = c.vehicles.find(v => norm(v.desc) === norm(d));
  if (have) { if (size && !have.size) have.size = size; return; }
  c.vehicles.push({ id: uid(), desc: d, size: size || '' }); c.updatedAt = now();
}
function ensureClient(name, vehicle, size) {
  const n = String(name || '').trim(); if (!n) return null;
  let c = clientByName(n);
  if (!c) { c = { id: uid(), name: n, phone: '', email: '', area: '', plan: '', notes: '', vehicles: [], createdAt: now(), updatedAt: now() }; S.clients.push(c); }
  addCar(c, vehicle, size);
  return c;
}
/* Version 1.0 kept only a client name on each job. Build the client list from those names, keeping every job as it was. */
function migrate(st) {
  st.jobs ||= []; st.savings ||= []; st.clients ||= []; st.docs ||= []; st.bookings ||= []; st.expenses ||= []; st.checks ||= []; st.supplies ||= []; st.drives ||= []; st.taxSet ||= [];
  if (st.settings.taxPct == null) st.settings.taxPct = 25;
  if (!st.settings.mileRates || typeof st.settings.mileRates !== 'object' || Array.isArray(st.settings.mileRates)) st.settings.mileRates = {};
  st.checks.forEach(c => { if (!c.counted || typeof c.counted !== 'object' || Array.isArray(c.counted)) { try { c.counted = greenNow(c); } catch (e) { c.counted = {}; } } });
  if (st.settings.remindDays == null) st.settings.remindDays = 3;
  st.settings.biz = { ...BIZ_DEFAULT, ...(st.settings.biz || {}) };
  st.settings.nextInvoice ||= 1001; st.settings.nextQuote ||= 1001;
  if (!Array.isArray(st.settings.shortcuts)) st.settings.shortcuts = ['savings', 'shopping', 'upcoming', 'quote'];
  st.clients.forEach(c => { c.vehicles ||= []; });
  st.jobs.forEach(j => { if (j.photos === undefined) return; if (!Array.isArray(j.photos)) { delete j.photos; return; } j.photos = j.photos.filter(p => p && typeof p.id === 'string').map(p => ({ id: p.id, kind: p.kind === 'after' ? 'after' : 'before', at: typeof p.at === 'string' ? p.at : '' })); if (!j.photos.length) delete j.photos; });
  if (st.timer && st.timer.photos && !Array.isArray(st.timer.photos)) st.timer.photos = [];
  const before = S; S = st;
  st.jobs.forEach(j => {
    if (j.clientId && clientById(j.clientId)) return;
    const c = ensureClient(j.client, j.vehicle, j.size);
    j.clientId = c ? c.id : '';
  });
  S = before;
  st.v = 6;
  return st;
}
const clientJobs = c => S.jobs.filter(j => j.clientId === c.id);
/* A repeat client is due when their plan's next visit is within the reminder window,
   unless they already have a booking coming up or you skipped this visit. */
function clientStats(c) {
  const js = clientJobs(c).sort((a, b) => b.date.localeCompare(a.date));
  const last = js[0] ? js[0].date : null, t = today();
  const booked = S.bookings.filter(b => b.clientId === c.id && b.status === 'booked' && b.date >= t).sort(byWhen)[0] || null;
  let next = null, due = false;
  if (c.plan && last) {
    const d = parse(last); d.setDate(d.getDate() + Number(c.plan)); next = ymd(d);
    const ahead = Number(S.settings.remindDays ?? 3);
    due = !booked && !(c.skipUntil && c.skipUntil >= next) && d <= addDays(new Date(), ahead);
  }
  return { js, spent: sum(js, total), last, next, due, booked };
}
const dueClients = () => S.clients.filter(c => c.plan).map(c => [c, clientStats(c)]).filter(([, st]) => st.due).sort((a, b) => a[1].next.localeCompare(b[1].next));
const firstName = n => String(n || '').trim().split(/\s+/)[0] || 'there';
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* Links that open Messages or Mail with the words filled in. Nothing is sent until you press Send there. */
function smsTo(phone, body) { const n = phone ? String(phone).replace(/[^\d+]/g, '') : ''; return 'sms:' + n + (body ? (isIOS() ? '&' : '?') + 'body=' + encodeURIComponent(body) : ''); }
function mailTo(email, subject, body) { return 'mailto:' + encodeURIComponent(String(email || '').trim()).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body); }
const fillIn = (tpl, vals) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => vals[k] != null ? vals[k] : m);
function reminderText(c, st) {
  return fillIn(S.settings.biz.remindText || BIZ_DEFAULT.remindText, { first: firstName(c.name), name: c.name, date: st.next ? parse(st.next).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : 'soon', business: S.settings.biz.name || 'Spring Cleaning' });
}
function planFromService(name) {
  const n = String(name || '').toLowerCase();
  if (/bi-?weekly|every\s*(2|two)\s*w|2\s*-?\s*wk/.test(n)) return '14';
  if (/monthly|every\s*month/.test(n)) return '30';
  return '';
}
function addDays(d, n) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + n); return x; }
function dueText(st) {
  if (st.booked) return 'Booked ' + dayLabel(st.booked.date) + (st.booked.time ? ' at ' + time12(st.booked.time) : '');
  if (!st.next) return '';
  const days = Math.round((parse(st.next) - addDays(new Date(), 0)) / 864e5);
  return days < 0 ? 'Visit was due ' + shortDate(st.next) : days === 0 ? 'Visit due today' : (st.due ? 'Visit due ' : 'Next visit ') + shortDate(st.next);
}

/* ---------- derived numbers ---------- */
function jobsBetween(a, b) { return S.jobs.filter(j => { const d = parse(j.date); return d >= a && d < b; }); }
function weekRange(offset = 0) { const a = weekStartOf(new Date()); a.setDate(a.getDate() + offset * 7); const b = new Date(a); b.setDate(b.getDate() + 7); return [a, b]; }
function monthRange(offset = 0) { const n = new Date(); const a = new Date(n.getFullYear(), n.getMonth() + offset, 1); const b = new Date(a.getFullYear(), a.getMonth() + 1, 1); return [a, b]; }
function savedInMonth(key) {
  return r2(sum(S.jobs.filter(j => monthKey(j.date) === key), j => j.saved || 0) + sum(S.savings.filter(s => monthKey(s.date) === key), s => s.amount || 0));
}

/* ---------- rendering ---------- */
function jobRow(j) {
  const bits = [shortDate(j.date), j.vehicle || sizeName(j.size), jobService(j), (j.photos || []).length ? plural(j.photos.length, 'photo', 'photos') : ''].filter(Boolean);
  const row = `<button class="job" data-job="${esc(j.id)}"><b>${esc(j.client || 'No name')}</b><span class="amt">${money(total(j))}</span><span class="sub">${esc(bits.join(' · '))}</span></button>`;
  /* 1.16 swipe a job left for its quick actions */
  const acts = [(j.photos || []).length ? `<button type="button" class="swa post" data-act="postJob" data-jid="${esc(j.id)}">Post</button>` : '',
    `<button type="button" class="swa copy" data-act="copyJob" data-jid="${esc(j.id)}">Again</button>`,
    `<button type="button" class="swa inv" data-act="jobInvoice" data-jid="${esc(j.id)}">${S.docs.some(d => d.jobId === j.id && d.kind === 'invoice') ? 'Invoice' : 'Receipt'}</button>`].join('');
  return `<div class="swrow">${row}<div class="swacts" aria-label="Actions for ${esc(j.client || 'this job')}">${acts}</div></div>`;
}
function sortedJobs() { return [...S.jobs].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '')); }

function renderHome() {
  const wk = jobsBetween(...weekRange()), mo = jobsBetween(...monthRange());
  hello(); renderTimer(); renderShortcuts(); renderHub(); countUp($('#hWeek'), sum(wk, total)); $('#hWeekJobs').textContent = wk.length + (wk.length === 1 ? ' job' : ' jobs');
  countUp($('#hMonth'), sum(mo, total)); $('#hMonthJobs').textContent = mo.length + (mo.length === 1 ? ' job' : ' jobs');
  const wr = weekRange(), mr = monthRange();
  if (expBetween(...wr).length) $('#hWeekJobs').textContent += ' · kept ' + moneyS(keptBetween(...wr));
  if (expBetween(...mr).length) $('#hMonthJobs').textContent += ' · kept ' + moneyS(keptBetween(...mr));
  $('#saveCard').innerHTML = savingsSummary();
  renderUnpaidCard();
  renderUpCard();
  renderSupCard();
  const due = dueClients();
  $('#dueCard').hidden = !due.length;
  if (due.length) $('#dueCard').innerHTML = `<h3 style="margin:0">Repeat clients due</h3><p class="muted small" style="margin:2px 0 0">Text them a reminder, book them, or skip this visit.</p><div class="duelist">${due.slice(0, 5).map(([c, st]) => dueRow(c, st)).join('')}</div>${due.length > 5 ? `<p class="small" style="margin:10px 0 0"><a href="#clients">${due.length - 5} more on Clients</a></p>` : ''}`;
  const recent = sortedJobs().slice(0, 6);
  $('#recent').innerHTML = recent.length ? recent.map(j => jobRow(j)).join('') : `<div class="empty">No jobs yet. Tap <b>Log a finished job</b> after your next detail.</div>`;
  const nudge = $('#backupNudge');
  const days = S.settings.lastBackup ? Math.floor((Date.now() - new Date(S.settings.lastBackup)) / 864e5) : null;
  if (S.jobs.length >= 3 && (days === null || days >= 7)) {
    nudge.hidden = false;
    nudge.innerHTML = `<b>${days === null ? 'No backup saved yet.' : 'Last backup was ' + days + ' days ago.'}</b> <span class="muted">If this phone is lost or reset, a backup file keeps your jobs.</span><div class="btnrow"><button data-act="exportJson">Save a backup now</button></div>`;
  } else nudge.hidden = true;
  renderTickets(); swPeek();
}
/* 1.16 today tickets: the cards under the green card sit side by side like order tickets */
function renderTickets() {
  const tk = [...document.querySelectorAll('#tickets > .ticket')].filter(t => !t.hidden && t.innerHTML.trim());
  tk.forEach((t, i) => { t.dataset.no = String(i + 1).padStart(2, '0'); });
  const w = $('#tkWrap'); if (w) w.hidden = !tk.length; const box = $('#tickets'); if (box) box.classList.toggle('one', tk.length === 1);
  const c = $('#tkCount'); if (c) c.textContent = tk.length > 1 ? plural(tk.length, 'ticket', 'tickets') + ' · swipe to see them all' : tk.length ? '1 ticket' : '';
}

function dueRow(c, st) {
  return `<div class="duerow"><button class="job" data-client="${esc(c.id)}"><b>${esc(c.name)}</b><span class="amt"><span class="badge due">Due</span></span><span class="sub">${esc(dueText(st))} · ${esc(PLANS[c.plan] || '')}</span></button>
    <div class="mini">${c.phone ? `<a href="${esc(smsTo(c.phone, reminderText(c, st)))}" data-act="remindSent" data-cid="${esc(c.id)}">Text reminder</a>` : `<span class="muted small">No phone saved</span>`}<button type="button" data-act="bookDue" data-cid="${esc(c.id)}">Book</button><button type="button" class="ghost" data-act="skipDue" data-cid="${esc(c.id)}">Skip this time</button></div></div>`;
}
function savingsSummary() {
  const key = ymd(new Date()).slice(0, 7), goal = S.settings.goal || 0, got = savedInMonth(key);
  const pct = goal ? Math.min(100, got / goal * 100) : 0;
  const n = new Date(), dim = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(), left = dim - n.getDate();
  let line;
  if (!goal) line = 'Set a monthly goal under More.';
  else if (got >= goal) line = 'Goal reached for ' + monthName(key, true) + '. Nice work.';
  else line = money(goal - got) + ' to go, with ' + left + (left === 1 ? ' day' : ' days') + ' left this month.';
  const mr = monthRange(), spent = sum(expBetween(...mr), x => x.amount || 0);
  const keptLine = spent ? `<div class="muted small" style="margin-top:4px">After ${money(spent)} in expenses, you kept ${moneyS(keptBetween(...mr))} from jobs this month.</div>` : '';
  return `<div class="save-top"><h3 style="margin:0">Savings this month</h3><strong>${money(got)} <span class="muted" style="font-size:16px;font-weight:600">of ${money(goal)}</span></strong></div>
    <div class="progress" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <div class="muted">${esc(line)}</div>${keptLine}`;
}

function renderJobs() {
  if (!jobKind) jobKind = activeBookings().length ? 'up' : 'done';
  document.querySelectorAll('#jobSeg button').forEach(b => b.classList.toggle('on', b.dataset.jk === jobKind));
  $('#search').placeholder = jobKind === 'up' ? 'Search bookings' : 'Search client, car, service, notes';
  $('#upView').hidden = jobKind !== 'up'; $('#jobList').hidden = jobKind === 'up';
  if (jobKind === 'up') { renderUpcoming(); return; }
  const q = $('#search').value.trim().toLowerCase();
  let list = sortedJobs();
  if (q) list = list.filter(j => [j.client, j.vehicle, jobService(j), j.notes, j.method, (j.addons || []).map(a => a.name).join(' '), sizeName(j.size)].join(' ').toLowerCase().includes(q));
  if (!list.length) { $('#jobList').innerHTML = `<div class="empty">${q ? 'No jobs match that search.' : 'Jobs you log show up here, grouped by month.'}</div>`; return; }
  const groups = {};
  list.forEach(j => (groups[monthKey(j.date)] ||= []).push(j));
  $('#jobList').innerHTML = Object.keys(groups).map(k => `<div class="month-h">${esc(monthName(k))}<span>${money(sum(groups[k], total))} · ${groups[k].length}</span></div><div class="list">${groups[k].map(j => jobRow(j)).join('')}</div>`).join('');
}

function renderClients() {
  const q = norm($('#clientSearch').value);
  let list = S.clients.map(c => [c, clientStats(c)]);
  if (q) list = list.filter(([c]) => norm([c.name, c.phone, c.email, c.area, c.notes, c.vehicles.map(v => v.desc).join(' ')].join(' ')).includes(q));
  const dueN = list.filter(([, st]) => st.due).length;
  list.sort((a, b) => (b[1].due - a[1].due) || (b[1].last || '').localeCompare(a[1].last || '') || a[0].name.localeCompare(b[0].name));
  if (!list.length) { $('#clientList').innerHTML = `<div class="empty">${q ? 'No clients match that search.' : 'Clients show up here when you log a job with their name, or tap Add.'}</div>`; return; }
  $('#clientList').innerHTML = (dueN && !q ? `<p class="muted small" style="margin:10px 4px 0">${dueN} repeat ${dueN === 1 ? 'client is' : 'clients are'} due. They're at the top.</p>` : '') + `<div class="list" style="margin-top:8px">${list.map(([c, st]) => {
    const bits = [st.js.length + (st.js.length === 1 ? ' job' : ' jobs'), st.last ? 'last ' + shortDate(st.last) : 'no jobs yet', c.vehicles[0] ? c.vehicles[0].desc : ''].filter(Boolean);
    const badge = st.due ? '<span class="badge due">Due</span>' : st.booked && c.plan ? '<span class="badge">Booked</span>' : c.plan ? `<span class="badge">${PLAN_SHORT[c.plan] || 'Plan'}</span>` : '';
    return `<button class="job" data-client="${esc(c.id)}"><b>${esc(c.name)}${badge}</b><span class="amt">${money(st.spent)}</span><span class="sub">${esc(bits.join(' · '))}</span></button>`;
  }).join('')}</div>`;
}

function renderMoney() {
  document.querySelectorAll('#periodSeg button').forEach(b => b.classList.toggle('on', b.dataset.p === period));
  const rows = [];
  const ranges = period === 'week' ? [-7, weekRange, d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })] : [-5, monthRange, d => d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })];
  for (let i = ranges[0]; i <= 0; i++) {
    const [a, b] = ranges[1](i);
    rows.push({ label: ranges[2](a), v: sum(jobsBetween(a, b), total), x: sum(expBetween(a, b), e => e.amount || 0), now: i === 0 });
  }
  const anyExp = rows.some(r => r.x);
  const span = period === 'week' ? 'last 8 weeks (week starting)' : 'last 6 months';
  $('#barsTitle').textContent = anyExp ? 'What you kept, ' + span : span[0].toUpperCase() + span.slice(1);
  $('#barsKey').hidden = !anyExp;
  const max = Math.max(1, ...rows.map(r => r.v));
  $('#bars').innerHTML = rows.map(r => {
    const kept = r2(r.v - r.x), spentW = r.v ? Math.min(r.x, r.v) / max * 100 : 0, keptW = Math.max(0, kept) / max * 100;
    return `<div class="bar${r.now ? ' now' : ''}"><span>${esc(r.label)}</span><div class="track"><div class="fill" style="width:${keptW}%"></div>${spentW ? `<div class="spent" style="width:${spentW}%"></div>` : ''}</div><span class="v${kept < 0 ? ' neg' : ''}">${moneyS(anyExp ? kept : r.v)}</span></div>`;
  }).join('');

  const [a, b] = period === 'week' ? weekRange() : monthRange();
  const js = jobsBetween(a, b), xs = expBetween(a, b);
  const earned = sum(js, total), tips = sum(js, j => j.tip || 0), spent = sum(xs, x => x.amount || 0), kept = r2(earned - spent);
  const by = (arr, f, v) => { const m = {}; arr.forEach(j => { const k = f(j) || 'Not set'; m[k] = r2((m[k] || 0) + v(j)); }); return Object.entries(m).sort((x, y) => y[1] - x[1]); };
  const list = arr => arr.length ? `<div class="rows">${arr.map(([k, v]) => `<div><span>${esc(k)}</span><span>${money(v)}</span></div>`).join('')}</div>` : '<p class="muted">Nothing logged yet.</p>';
  $('#breakdown').innerHTML = `<h3>${period === 'week' ? 'This week' : 'This month'}</h3>
    <div class="kv"><div><small>Earned</small><b>${money(earned)}</b></div><div><small>Expenses</small><b>${money(spent)}</b></div>
    <div class="keep"><small>You kept</small><b class="${kept < 0 ? 'neg' : ''}">${moneyS(kept)}</b></div><div><small>Jobs</small><b>${js.length}</b></div>
    <div><small>Per job</small><b>${money(js.length ? earned / js.length : 0)}</b></div><div><small>Tips</small><b>${money(tips)}</b></div></div>
    <h3 class="sp">By service</h3>${list(by(js, jobService, total))}<h3 class="sp">By how they paid</h3>${list(by(js, j => j.method, total))}`;

  const xsAll = [...xs].sort((p, q) => q.date.localeCompare(p.date) || (q.createdAt || '').localeCompare(p.createdAt || ''));
  $('#expBlock').innerHTML = `<div class="save-top"><h3 style="margin:0">Expenses ${period === 'week' ? 'this week' : 'this month'}</h3><strong>${money(spent)}</strong></div>
    <p class="muted small" style="margin:4px 0 0">Supplies, gas and gear. They come out of what you earned, so you see what you actually kept.</p>
    ${xs.length ? list(by(xs, x => x.category, x => x.amount || 0)) : ''}
    <div class="btnrow"><button data-act="newExpense">Add an expense</button></div>
    ${xsAll.length ? `<div class="list" style="margin-top:12px">${xsAll.slice(0, 15).map(expRow).join('')}</div>` : `<div class="empty" style="margin-top:12px">No expenses ${period === 'week' ? 'this week' : 'this month'}. Add gas and supplies as you buy them.</div>`}`;

  const key = ymd(new Date()).slice(0, 7);
  const entries = [
    ...S.jobs.filter(j => j.saved > 0).map(j => ({ date: j.date, amount: j.saved, label: 'From ' + (j.client || 'a job'), job: j.id })),
    ...S.savings.map(s => ({ date: s.date, amount: s.amount, label: s.note || 'Set aside', save: s.id }))
  ].sort((x, y) => y.date.localeCompare(x.date));
  const months = [];
  for (let i = -5; i <= 0; i++) { const [m] = monthRange(i); const k = ymd(m).slice(0, 7); months.push([k, savedInMonth(k)]); }
  const allTime = sum(entries, e => e.amount);
  renderHourBlock();
  renderTaxBlock();
  $('#savingsBlock').innerHTML = savingsSummary() + `
    <div class="kv" style="margin-top:14px"><div><small>Saved so far, all time</small><b>${money(allTime)}</b></div><div><small>Goal per month</small><b>${money(S.settings.goal || 0)}</b></div></div>
    <div class="rows">${months.map(([k, v]) => `<div><span>${esc(monthName(k, false))}</span><span>${money(v)}${S.settings.goal ? (v >= S.settings.goal ? ' ✓' : '') : ''}</span></div>`).reverse().join('')}</div>
    <div class="btnrow"><button data-act="newSaving">Add money set aside</button></div>
    ${entries.length ? `<h3 class="sp">Recent entries</h3><div class="list">${entries.slice(0, 12).map(e => `<button class="job" ${e.job ? `data-job="${esc(e.job)}"` : `data-save="${esc(e.save)}"`}><b>${esc(e.label)}</b><span class="amt">${money(e.amount)}</span><span class="sub">${esc(shortDate(e.date))}</span></button>`).join('')}</div>` : ''}`;
}

function expRow(x) {
  return `<button class="job" data-exp="${esc(x.id)}"><b>${esc(x.note || x.category || 'Expense')}</b><span class="amt">−${money(x.amount || 0)}</span><span class="sub">${esc([shortDate(x.date), x.category].filter(Boolean).join(' · '))}</span></button>`;
}
function renderMore() {
  $('#goalInput').value = S.settings.goal || '';
  $('#weekStart').value = String(S.settings.weekStart);
  const p = v => v == null ? '' : v;
  $('#priceEditor').innerHTML = `<div class="phead"><span>Service</span><span>Sedan</span><span>2-row</span><span>3-row</span><span></span></div>` +
    S.settings.services.map(s => `<div class="prow" data-svc="${esc(s.id)}"><input data-f="name" value="${esc(s.name)}" aria-label="Service name">
      ${SIZES.map(([k, n]) => `<input data-f="${k}" type="number" inputmode="decimal" value="${esc(p(s.prices[k]))}" aria-label="${esc(s.name + ' ' + n + ' price')}">`).join('')}
      <button class="x" data-act="delService" aria-label="Remove ${esc(s.name)}">✕</button></div>`).join('');
  $('#addonEditor').innerHTML = S.settings.addons.map(a => `<div class="prow add" data-addon="${esc(a.id)}"><input data-f="name" value="${esc(a.name)}" aria-label="Add-on name"><input data-f="price" type="number" inputmode="decimal" value="${esc(p(a.price))}" aria-label="${esc(a.name + ' price')}"><button class="x" data-act="delAddon" aria-label="Remove ${esc(a.name)}">✕</button></div>`).join('');
  $('#backupInfo').textContent = S.settings.lastBackup ? 'Last backup saved ' + new Date(S.settings.lastBackup).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '.' : 'No backup saved yet. Save one now and then once a week, into Files or iCloud Drive.';
  $('#ver').textContent = VERSION;
  $('#remindDays').value = S.settings.remindDays ?? 3;
  document.querySelectorAll('[data-biz]').forEach(i => { i.value = S.settings.biz[i.dataset.biz] ?? ''; });
  renderSocialLinks();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  $('#installCard').innerHTML = standalone ? `<h3>Installed on this phone</h3><p class="muted" style="margin:0">It opens from your home screen and works with no signal.</p>` :
    `<h3>Put it on your home screen</h3>${ios ? `<ol class="steps"><li>In Safari, tap the Share button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Home Base from the new icon, and log jobs there from now on.</li></ol>` :
      `<ol class="steps"><li>In Chrome, tap the ⋮ menu.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open Home Base from the new icon, and log jobs there from now on.</li></ol>`}
      <p class="muted small">The home screen app keeps its own copy of your data, separate from the browser tab.</p>`;
  storageInfo();
}
async function storageInfo() {
  const n = (k, a, b) => k + ' ' + (k === 1 ? a : b);
  let t = `${n(S.jobs.length, 'job', 'jobs')}, ${n(S.bookings.length, 'booking', 'bookings')}, ${n(S.clients.length, 'client', 'clients')}, ${n(S.docs.length, 'invoice or quote', 'invoices and quotes')}, ${n(S.expenses.length, 'expense', 'expenses')}, ${n(S.checks.length, 'car checklist', 'car checklists')}, ${n(S.supplies.length, 'supply', 'supplies')} and ${n(S.savings.length, 'savings entry', 'savings entries')}, saved on this phone only.`;
  try { if (navigator.storage && navigator.storage.persisted && await navigator.storage.persisted()) t += ' The phone has marked this storage as kept.'; } catch (e) {}
  const ps = await photoStats();
  if (ps.n) t += ` Photos: ${ps.n}, about ${ps.mb || 0.1} MB. Backups include them, so the file is bigger.`;
  $('#storageInfo').textContent = t;
  const lite = $('#liteBackup'); if (lite) lite.hidden = !ps.n;
}

function render() {
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== 'v-' + view);
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === view || (a.dataset.v === 'home' && view !== 'jobs')));
  $('#backHome').hidden = view === 'home' || view === 'jobs';
  $('#viewName').textContent = { home: 'Home base', jobs: 'Jobs', clients: 'Clients', docs: 'Invoices and quotes', money: 'Money', stock: 'Stock and shopping', more: 'More' }[view];
  ({ home: renderHome, jobs: renderJobs, clients: renderClients, docs: renderDocs, money: renderMoney, stock: renderStock, more: renderMore })[view]();
}
function route() { const h = location.hash.slice(1); view = VIEWS.includes(h) ? h : 'home'; render(); window.scrollTo(0, 0); enterView(view); if (pendingSel) requestAnimationFrame(jumpTo); }

/* ---------- job sheet ---------- */
const F = () => $('#jobForm').elements;
let form = { size: 'sedan', addons: [], method: '', amountTouched: false };
function suggested() {
  const svc = S.settings.services.find(s => s.id === F().service.value);
  const base = svc ? svc.prices[form.size] : null;
  const adds = form.addons.map(id => S.settings.addons.find(a => a.id === id)).filter(Boolean);
  if (base == null && !adds.length) return null;
  return { total: r2((base || 0) + sum(adds, a => a.price || 0)), base, adds, noBase: svc && base == null };
}
function refreshSheet() {
  $('#sizeSeg').innerHTML = SIZES.map(([k, n]) => `<button type="button" data-size="${k}" class="${form.size === k ? 'on' : ''}">${esc(n)}</button>`).join('');
  $('#addonChips').innerHTML = S.settings.addons.map(a => `<button type="button" class="chip${form.addons.includes(a.id) ? ' on' : ''}" data-addon-chip="${esc(a.id)}">${esc(a.name)}${a.price ? ' +' + money(a.price) : ''}</button>`).join('');
  $('#methodChips').innerHTML = METHODS.map(m => `<button type="button" class="chip${form.method === m ? ' on' : ''}" data-method="${esc(m)}">${esc(m)}</button>`).join('');
  const sg = suggested();
  $('#suggest').innerHTML = sg ? `Price list: <b>${money(sg.total)}</b>${sg.noBase ? ' (no price set for this size)' : ''}${form.amountTouched ? ` · <button type="button" class="link" style="font-size:14px;min-height:0" data-act="useSuggest">use this</button>` : ''}` : '';
  if (sg && !form.amountTouched) F().amount.value = sg.total || '';
  refreshCars();
}
function refreshCars() {
  const c = clientByName(F().client.value);
  const cars = c ? c.vehicles : [];
  $('#carChips').innerHTML = cars.length ? cars.map(v => `<button type="button" class="chip car" data-car="${esc(v.id)}">${esc(v.desc)}${v.size ? ' · ' + esc(sizeName(v.size)) : ''}</button>`).join('') : '';
}
function openJob(j, forClient) {
  editingJob = j || null; pendingBooking = null;
  const f = F();
  $('#serviceSel').innerHTML = S.settings.services.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('') +
    (j && j.serviceId && !S.settings.services.some(s => s.id === j.serviceId) ? `<option value="${esc(j.serviceId)}">${esc(j.serviceName || 'Old service')}</option>` : '');
  const names = [...new Set([...S.clients.map(x => x.name), ...S.jobs.map(x => x.client)].filter(Boolean))].sort();
  $('#jobClientList').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
  f.date.value = j ? j.date : today();
  f.client.value = j ? (clientById(j.clientId) || {}).name || j.client || '' : forClient ? forClient.name : '';
  f.vehicle.value = j ? j.vehicle || '' : forClient && forClient.vehicles.length === 1 ? forClient.vehicles[0].desc : '';
  f.service.value = j ? j.serviceId : S.settings.services[0]?.id || '';
  f.amount.value = j && j.amount ? j.amount : '';
  f.tip.value = j && j.tip ? j.tip : '';
  f.saved.value = j && j.saved ? j.saved : '';
  f.notes.value = j ? j.notes || '' : '';
  setJobTime(jobMins(j));
  f.miles.value = j && j.miles ? j.miles : '';
  const oneCar = !j && forClient && forClient.vehicles.length === 1 ? forClient.vehicles[0] : null;
  form = { size: j ? j.size || 'sedan' : oneCar && oneCar.size ? oneCar.size : 'sedan', addons: j ? (j.addons || []).map(a => a.id) : [], method: j ? j.method || '' : '', amountTouched: !!j, fromTimer: false, milesGuess: false, photos: j ? (j.photos || []).map(p => ({ ...p })) : [] };
  renderFormPhotos();
  if (!j) jobMilesGuess();
  $('#sheetTitle').textContent = j ? 'Edit job' : 'Log a job';
  $('#delJob').hidden = !j;
  const inv = j && S.docs.find(d => d.jobId === j.id && d.kind === 'invoice');
  $('#jobInvoiceBtn').hidden = !j;
  $('#jobInvoiceBtn').textContent = inv ? 'Open its invoice ' + inv.number : 'Make a receipt or invoice for this job';
  const jc = j && checkForJob(j);
  $('#jobCheckBtn').hidden = !j;
  $('#jobCheckBtn').textContent = jc && checkCounts(jc).any ? 'Car checklist · ' + checkCounts(jc).short : 'Car checklist for this job';
  refreshSheet();
  openSheet('#jobSheet');
}
function saveJob(e) {
  e.preventDefault();
  const f = F();
  if (!f.date.value) { f.date.focus(); return; }
  const svc = S.settings.services.find(s => s.id === f.service.value);
  const old = editingJob;
  const j = {
    id: old ? old.id : uid(), createdAt: old ? old.createdAt : now(), updatedAt: now(),
    date: f.date.value, client: f.client.value.trim(), clientId: '', vehicle: f.vehicle.value.trim(), size: form.size,
    serviceId: f.service.value, serviceName: svc ? svc.name : (old && old.serviceName) || '',
    addons: form.addons.map(id => S.settings.addons.find(a => a.id === id) || (old && (old.addons || []).find(a => a.id === id))).filter(Boolean).map(a => ({ id: a.id, name: a.name, price: a.price || 0 })),
    amount: num(f.amount.value), tip: num(f.tip.value), method: form.method, saved: num(f.saved.value), notes: f.notes.value.trim()
  };
  const mins = Math.round(num(f.hrs.value) * 60 + num(f.mins.value)); if (mins > 0) j.minutes = mins;
  const mi = mi1(num(f.miles.value)); if (mi > 0) j.miles = mi;
  if (form.photos && form.photos.length) j.photos = form.photos.map(p => ({ id: p.id, kind: p.kind, at: p.at }));
  const c = ensureClient(j.client, j.vehicle, j.size);
  if (c) { j.clientId = c.id; j.client = c.name; }
  let planNote = '';
  if (c && !c.plan && svc) { const p = planFromService(svc.name); if (p) { c.plan = p; c.updatedAt = now(); planNote = '. ' + firstName(c.name) + ' is now on ' + PLANS[p].toLowerCase(); } }
  if (old) S.jobs[S.jobs.findIndex(x => x.id === old.id)] = j; else S.jobs.push(j);
  const towelNote = old ? '' : towelsUse(j);
  const pb = !old && pendingBooking && bookingById(pendingBooking.id);
  if (pb) { Object.assign(pb, { status: 'done', jobId: j.id, updatedAt: now() }); S.checks.forEach(ch => { if (ch.bookingId === pb.id && !ch.jobId) { ch.jobId = j.id; ch.updatedAt = now(); } }); pendingBooking = null; }
  /* 1.18 job done: bring its checklist's product count up to date. applyUsage only moves what changed since the
     last count, so a job that's already counted, edited or saved again is never charged twice. */
  if (!old) { const jc = checkForJob(j); if (jc) applyUsage(jc); }
  if (!old && form.fromTimer) S.timer = null;
  persist(); closeSheet(); render();
  if (!old) openWrap(j);
  toast((old ? 'Job updated' : (pb ? 'Booking done. Job saved: ' : 'Job saved: ') + money(total(j))) + planNote + towelNote);
  if (!old) cheer(false);
  askPersist();
}
function deleteJob() {
  const j = editingJob; if (!j) return;
  const tw = S.towels ? JSON.stringify(S.towels) : null;
  S.jobs = S.jobs.filter(x => x.id !== j.id); towelsGiveBack(j); persist(); closeSheet(); render();
  toast('Job deleted', 'Undo', () => { S.jobs.push(j); if (tw) S.towels = JSON.parse(tw); persist(); render(); });
}

/* ---------- savings sheet ---------- */
function openSaving(s) {
  editingSave = s || null;
  const f = $('#saveForm').elements;
  f.date.value = s ? s.date : today(); f.amount.value = s ? s.amount : ''; f.note.value = s ? s.note || '' : '';
  $('#delSave').hidden = !s;
  openSheet('#saveSheet');
}
function saveSaving(e) {
  e.preventDefault();
  const f = $('#saveForm').elements, amt = num(f.amount.value);
  if (!amt) { f.amount.focus(); return; }
  const s = { id: editingSave ? editingSave.id : uid(), createdAt: editingSave ? editingSave.createdAt : now(), updatedAt: now(), date: f.date.value || today(), amount: amt, note: f.note.value.trim() };
  const mk = ymd(new Date()).slice(0, 7), goal = S.settings.goal || 0, hadGoal = goal && savedInMonth(mk) >= goal;
  if (editingSave) S.savings[S.savings.findIndex(x => x.id === s.id)] = s; else S.savings.push(s);
  persist(); closeSheet(); render();
  if (goal && !hadGoal && savedInMonth(mk) >= goal) { toast('You hit your savings goal for ' + new Date().toLocaleDateString('en-US', { month: 'long' }) + '!'); cheer(true); }
  else { toast('Added ' + money(amt) + ' to savings'); sfx('coin'); }
}
function deleteSaving() {
  const s = editingSave; if (!s) return;
  S.savings = S.savings.filter(x => x.id !== s.id); persist(); closeSheet(); render();
  toast('Entry deleted', 'Undo', () => { S.savings.push(s); persist(); render(); });
}

/* ---------- expense sheet ---------- */
let editingExp = null, expCat = 'Supplies';
function expChips() { $('#expCats').innerHTML = EXP_CATS.map(c => `<button type="button" class="chip${expCat === c ? ' on' : ''}" data-ecat="${esc(c)}">${esc(c)}</button>`).join(''); }
function openExpense(x) {
  editingExp = x || null;
  const f = $('#expForm').elements;
  f.date.value = x ? x.date : today(); f.amount.value = x ? x.amount : ''; f.note.value = x ? x.note || '' : '';
  expCat = x ? x.category || 'Other' : 'Supplies'; expChips();
  $('#expTitle').textContent = x ? 'Edit expense' : 'Add an expense';
  $('#delExp').hidden = !x;
  openSheet('#expSheet');
}
function saveExpense(e) {
  e.preventDefault();
  const f = $('#expForm').elements, amt = num(f.amount.value);
  if (!amt) { f.amount.focus(); return; }
  const old = editingExp;
  const x = { id: old ? old.id : uid(), createdAt: old ? old.createdAt : now(), updatedAt: now(), date: f.date.value || today(), amount: amt, category: expCat, note: f.note.value.trim() };
  if (old) S.expenses[S.expenses.findIndex(y => y.id === x.id)] = x; else S.expenses.push(x);
  persist(); closeSheet(); render(); toast(old ? 'Expense updated' : 'Expense added: ' + money(amt) + ' for ' + expCat.toLowerCase());
}
function deleteExpense() {
  const x = editingExp; if (!x) return;
  S.expenses = S.expenses.filter(y => y.id !== x.id); persist(); closeSheet(); render();
  toast('Expense deleted', 'Undo', () => { S.expenses.push(x); persist(); render(); });
}

/* ---------- client sheet ---------- */
let cars = [];
const telHref = p => 'tel:' + String(p).replace(/[^\d+]/g, '');
const smsHref = p => 'sms:' + String(p).replace(/[^\d+]/g, '');
function carRows() {
  $('#carRows').innerHTML = cars.map(v => `<div class="carrow" data-carrow="${esc(v.id)}"><input data-cf="desc" value="${esc(v.desc)}" placeholder="e.g. 2021 Camry, gray" aria-label="Car"><select data-cf="size" aria-label="Size"><option value="">Size</option>${SIZES.map(([k, n]) => `<option value="${k}"${v.size === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><button type="button" class="x" data-act="delCar" aria-label="Remove car">✕</button></div>`).join('');
}
function openClient(c) {
  editingClient = c || null;
  const f = $('#clientForm').elements;
  f.name.value = c ? c.name : ''; f.phone.value = c ? c.phone || '' : ''; f.email.value = c ? c.email || '' : '';
  f.area.value = c ? c.area || '' : ''; f.plan.value = c ? c.plan || '' : ''; f.notes.value = c ? c.notes || '' : '';
  cars = c ? c.vehicles.map(v => ({ ...v })) : [{ id: uid(), desc: '', size: '' }];
  carRows();
  $('#clientTitle').textContent = c ? c.name : 'New client';
  $('#delClient').hidden = !c;
  if (c) {
    const st = clientStats(c);
    const acts = [st.due && c.phone && `<a class="alt" href="${esc(smsTo(c.phone, reminderText(c, st)))}" data-act="remindSent" data-cid="${esc(c.id)}">Text reminder</a>`, c.phone && `<a href="${esc(telHref(c.phone))}">Call</a>`, c.phone && `<a href="${esc(smsHref(c.phone))}">Text</a>`, c.email && `<a href="mailto:${esc(c.email)}">Email</a>`, `<button type="button" class="alt" data-act="jobForClient">Log a job</button>`, `<button type="button" class="alt" data-act="bookForClient">Book</button>`, `<button type="button" class="alt" data-act="quoteForClient">Quote</button>`].filter(Boolean).join('');
    $('#clientTop').innerHTML = `<div class="stats4"><div><small>Spent</small><b>${money(st.spent)}</b></div><div><small>Jobs</small><b>${st.js.length}</b></div><div><small>Last visit</small><b>${st.last ? esc(parse(st.last).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) : 'None'}</b></div><div><small>Per job</small><b>${money(st.js.length ? st.spent / st.js.length : 0)}</b></div></div>
      ${st.next || st.booked ? `<p class="${st.due ? '' : 'muted'}" style="margin:10px 0 0"><span class="badge${st.due ? ' due' : ''}" style="margin:0 6px 0 0">${st.due ? 'Due' : st.booked ? 'Booked' : 'Plan'}</span>${esc(dueText(st))}${st.due ? ` · <button type="button" class="link small" style="min-height:0;font-size:14px" data-act="skipDue" data-cid="${esc(c.id)}">Skip this time</button>` : ''}</p>` : ''}
      <div class="actions">${acts}</div>`;
    renderClientPhotos(c);
    $('#clientJobs').innerHTML = st.js.length ? `<h3 class="sp">Jobs</h3><div class="list">${st.js.map(j => jobRow(j)).join('')}</div>` : '';
  } else { $('#clientTop').innerHTML = ''; $('#clientJobs').innerHTML = ''; renderClientPhotos(null); }
  openSheet('#clientSheet');
}
function saveClient(e) {
  e.preventDefault();
  const f = $('#clientForm').elements, name = f.name.value.trim();
  if (!name) { f.name.focus(); return; }
  const other = clientByName(name);
  if (other && (!editingClient || other.id !== editingClient.id)) { toast('There is already a client named ' + other.name + '.'); return; }
  const c = editingClient || { id: uid(), createdAt: now() };
  Object.assign(c, { name, phone: f.phone.value.trim(), email: f.email.value.trim(), area: f.area.value.trim(), plan: f.plan.value, notes: f.notes.value.trim(),
    vehicles: cars.filter(v => v.desc.trim()).map(v => ({ id: v.id, desc: v.desc.trim(), size: v.size })), updatedAt: now() });
  if (!editingClient) S.clients.push(c);
  S.jobs.forEach(j => { if (j.clientId === c.id && j.client !== c.name) { j.client = c.name; j.updatedAt = now(); } });
  persist(); closeSheet(); render(); toast(editingClient ? 'Client updated' : 'Client added');
}
function deleteClient() {
  const c = editingClient; if (!c) return;
  const linked = S.jobs.filter(j => j.clientId === c.id).map(j => j.id);
  S.clients = S.clients.filter(x => x.id !== c.id);
  S.jobs.forEach(j => { if (j.clientId === c.id) j.clientId = ''; });
  persist(); closeSheet(); render();
  toast('Client deleted. Their jobs are kept.', 'Undo', () => { S.clients.push(c); S.jobs.forEach(j => { if (linked.includes(j.id)) j.clientId = c.id; }); persist(); render(); });
}

let openEl = null;
function openSheet(sel) { if (openEl) openEl.hidden = true; openEl = $(sel); openEl.hidden = false; openEl.firstElementChild.scrollTop = 0; document.body.classList.add('sheet-open'); document.body.style.overflow = 'hidden'; }
function closeSheet() { if (openEl) openEl.hidden = true; openEl = null; document.body.classList.remove('sheet-open'); document.body.style.overflow = ''; }

/* ---------- invoices and quotes ---------- */
const BIZ_DEFAULT = { name: 'Spring Cleaning', phone: '', email: '', site: '', pay: '', footer: 'Thank you for your business.', quoteDays: 14, desk: '',
  remindText: 'Hi {first}, it\'s {business}. Your next detail is due around {date}. Want me to put you on the schedule?',
  ig: '', fb: '', tt: '', gb: '', tags: '#mobiledetailing #cardetailing #autodetailing',
  postText: 'Fresh {service} on a {vehicle}. Before and after.\n\nBook your detail: {site}\n{tags}',
  review: '', reviewText: 'Hi {first}, thanks for having {business} out today! If you\'re happy with how it came out, a quick review would mean a lot{review}. And if a friend needs their car done, I\'d love the referral.' };
const DOC_LABEL = { invoice: 'Invoice', quote: 'Quote' };
const STATUS_LABEL = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined', invoiced: 'Invoiced', paid: 'Paid' };
let docKind = 'invoice', editingDoc = null, payingDoc = null;
let dform = { kind: 'invoice', size: 'sedan', lines: [] };
const docById = id => S.docs.find(d => d.id === id);
const lineAmt = l => r2((Number(l.qty) || 0) * (Number(l.price) || 0));
const docSub = d => sum(d.lines || [], lineAmt);
const docTotal = d => r2(Math.max(0, docSub(d) - (d.discount || 0)));
const longDate = s => parse(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const isLate = d => d.kind === 'invoice' && d.status === 'sent' && d.due && d.due < today();
const unpaid = () => S.docs.filter(d => d.kind === 'invoice' && d.status === 'sent');
function badgeFor(d) {
  if (isLate(d)) return '<span class="badge late">Overdue</span>';
  const cls = d.status === 'paid' || d.status === 'accepted' ? 'paid' : d.status === 'draft' ? 'draft' : d.status === 'declined' ? 'late' : '';
  return `<span class="badge ${cls}">${STATUS_LABEL[d.status] || ''}</span>`;
}
function docRow(d) {
  const first = (d.lines || [])[0];
  const bits = [shortDate(d.date), d.vehicle, first && first.desc].filter(Boolean);
  return `<button class="job" data-doc="${esc(d.id)}"><b>${esc(d.client || 'No name')}${badgeFor(d)}</b><span class="amt">${money(docTotal(d))}</span><span class="sub">${esc(d.number)} · ${esc(bits.join(' · '))}</span></button>`;
}
/* 1.16 swipe an invoice or quote left: mark paid, or send it */
function docSwRow(d) {
  const open = d.kind === 'invoice' && d.status !== 'paid';
  const acts = (open ? `<button type="button" class="swa paid" data-act="swPaid" data-did="${esc(d.id)}">Paid</button>` : '') +
    `<button type="button" class="swa send" data-act="swSend" data-did="${esc(d.id)}">${d.status === 'paid' ? 'Receipt' : 'Send'}</button>`;
  return `<div class="swrow">${docRow(d)}<div class="swacts" aria-label="Actions for ${esc(d.number)}">${acts}</div></div>`;
}
function nextNumber(kind) {
  const k = kind === 'quote' ? 'nextQuote' : 'nextInvoice';
  const n = S.settings[k] || 1001; S.settings[k] = n + 1;
  return (kind === 'quote' ? 'Q-' : 'INV-') + n;
}
function fixNumbers() {
  ['invoice', 'quote'].forEach(kind => {
    const k = kind === 'quote' ? 'nextQuote' : 'nextInvoice';
    const max = Math.max(1000, ...S.docs.filter(d => d.kind === kind).map(d => parseInt(String(d.number).replace(/\D/g, ''), 10) || 0));
    S.settings[k] = Math.max(S.settings[k] || 1001, max + 1);
  });
}
function renderDocs() {
  document.querySelectorAll('#docSeg button').forEach(b => b.classList.toggle('on', b.dataset.dk === docKind));
  $('#newDocBtn').textContent = docKind === 'quote' ? 'New quote' : 'New invoice';
  const list = S.docs.filter(d => d.kind === docKind).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const mk = ymd(new Date()).slice(0, 7);
  if (docKind === 'invoice') {
    const open = unpaid(), late = open.filter(isLate), paidMo = list.filter(d => d.status === 'paid' && (d.paidDate || '').slice(0, 7) === mk);
    $('#docTotals').innerHTML = `<div><small>Waiting to be paid</small><b>${money(sum(open, docTotal))}</b><small>${open.length} ${open.length === 1 ? 'invoice' : 'invoices'}</small></div>` +
      `<div><small>Overdue</small><b>${money(sum(late, docTotal))}</b><small>${late.length} ${late.length === 1 ? 'invoice' : 'invoices'}</small></div>` +
      `<div><small>Paid this month</small><b>${money(sum(paidMo, docTotal))}</b><small>${paidMo.length} ${paidMo.length === 1 ? 'invoice' : 'invoices'}</small></div>`;
  } else {
    const open = list.filter(d => d.status === 'draft' || d.status === 'sent'), yes = list.filter(d => (d.status === 'accepted' || d.status === 'invoiced') && (d.updatedAt || '').slice(0, 7) === mk);
    $('#docTotals').innerHTML = `<div><small>Waiting on an answer</small><b>${money(sum(open, docTotal))}</b><small>${open.length} ${open.length === 1 ? 'quote' : 'quotes'}</small></div>` +
      `<div><small>Said yes this month</small><b>${money(sum(yes, docTotal))}</b><small>${yes.length} ${yes.length === 1 ? 'quote' : 'quotes'}</small></div>`;
  }
  $('#docList').innerHTML = list.length ? `<div class="list" style="margin-top:12px">${list.map(d => docSwRow(d)).join('')}</div>` :
    `<div class="empty" style="margin-top:12px">${docKind === 'quote' ? 'Quotes you make show up here. Tap <b>New quote</b> to price out a job before you book it.' : 'Invoices and receipts show up here. You can also make one from any job you logged.'}</div>`;
}
function renderUnpaidCard() {
  const open = unpaid().sort((a, b) => (a.due || a.date).localeCompare(b.due || b.date));
  const card = $('#unpaidCard'); card.hidden = !open.length;
  if (!open.length) return;
  card.innerHTML = `<h3 style="margin:0">Waiting to be paid · ${money(sum(open, docTotal))}</h3><div class="duelist">${open.slice(0, 3).map(d => docRow(d)).join('')}</div>` +
    (open.length > 3 ? `<a class="small" href="#docs">See all ${open.length}</a>` : '');
}

/* doc sheet */
const DF = () => $('#docForm').elements;
function svcPrice(s, size) { const p = s.prices[size]; return p == null ? (s.prices.sedan ?? null) : p; }
function fillAddList() {
  const size = dform.size;
  $('#addFromList').innerHTML = `<option value="">+ Add from your price list</option><optgroup label="Services">${S.settings.services.map(s => { const p = svcPrice(s, size); return `<option value="s:${esc(s.id)}">${esc(s.name)}${p != null ? ' · ' + money(p) : ''}</option>`; }).join('')}</optgroup>` +
    (S.settings.addons.length ? `<optgroup label="Add-ons">${S.settings.addons.map(a => `<option value="a:${esc(a.id)}">${esc(a.name)} · ${money(a.price || 0)}</option>`).join('')}</optgroup>` : '');
}
function lineRows() {
  $('#lineRows').innerHTML = (dform.lines.length ? `<div class="lhead"><span>Item</span><span>Qty</span><span>Price</span><span></span></div>` : '') +
    dform.lines.map(l => `<div class="lrow" data-line="${esc(l.id)}"><input data-lf="desc" value="${esc(l.desc)}" placeholder="What you did" aria-label="Item"><input data-lf="qty" type="number" inputmode="decimal" min="0" step="1" value="${esc(l.qty)}" aria-label="Quantity"><input data-lf="price" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(l.price ?? '')}" placeholder="0" aria-label="Price"><button type="button" class="x" data-act="delLine" aria-label="Remove line">✕</button></div>`).join('') +
    (dform.lines.length ? '' : `<p class="muted small" style="margin:4px 0">Pick from your price list below, or add your own line.</p>`);
}
function docTotalLive() {
  const d = { lines: dform.lines, discount: num(DF().discount.value) };
  $('#docTotal').textContent = money(docTotal(d));
}
function refreshDocSheet() {
  $('#docSizeSeg').innerHTML = SIZES.map(([k, n]) => `<button type="button" class="${dform.size === k ? 'on' : ''}" data-dsize="${k}">${esc(n)}</button>`).join('');
  fillAddList(); lineRows(); docTotalLive(); refreshDocCars();
}
function refreshDocCars() {
  const c = clientByName(DF().client.value), cs = c ? c.vehicles : [];
  $('#docCarChips').innerHTML = cs.map(v => `<button type="button" class="chip car" data-dcar="${esc(v.id)}">${esc(v.desc)}${v.size ? ' · ' + esc(sizeName(v.size)) : ''}</button>`).join('');
}
function docActions(d) {
  if (!d) return `<p class="muted small center" style="margin-top:10px">After you save, you can preview it and share it from your phone.</p>`;
  const b = (act, label, cls) => `<button type="button" class="${cls || 'ghost'}" data-act="${act}">${label}</button>`;
  const a = [b('previewDoc', 'Preview and send', 'peach')];
  if (d.kind === 'quote') {
    if (d.status === 'draft') a.push(b('markSent', 'Mark as sent'));
    if (d.status === 'draft' || d.status === 'sent') a.push(b('acceptQuote', 'Client said yes'), b('declineQuote', 'Client said no'));
    if (d.status === 'accepted') a.push(b('quoteToInvoice', 'Make the invoice', ''));
    if (d.status === 'declined') a.push(b('reopenDoc', 'Reopen quote'));
    if (d.status === 'invoiced' && docById(d.invoiceId)) a.push(b('openInvoice', 'Open the invoice'));
  } else {
    if (d.status === 'draft') a.push(b('markSent', 'Mark as sent'));
    if (d.status !== 'paid') a.push(b('markPaid', 'Mark as paid', ''));
    else { if (d.jobId && S.jobs.some(j => j.id === d.jobId)) a.push(b('openDocJob', 'Open the job')); a.push(b('unpayDoc', 'Mark as unpaid')); }
  }
  return `<div class="docacts">${a.join('')}</div>`;
}
function docStatusLine(d) {
  if (!d) return '';
  let t = '';
  if (d.status === 'paid') t = 'Paid ' + longDate(d.paidDate || d.date) + (d.paidMethod ? ' by ' + d.paidMethod : '');
  else if (isLate(d)) t = 'Was due ' + longDate(d.due);
  else if (d.status === 'sent') t = d.kind === 'quote' ? 'Waiting on an answer' : 'Due ' + longDate(d.due || d.date);
  else if (d.status === 'draft') t = 'Not sent yet';
  else if (d.status === 'invoiced') t = 'Turned into an invoice';
  else if (d.status === 'accepted') t = 'Ready to invoice when the job is done';
  return `<div class="statusline">${badgeFor(d)}<span class="muted">${esc(t)}</span></div>`;
}
function openDoc(d, opts = {}) {
  editingDoc = d || null;
  const kind = d ? d.kind : opts.kind || docKind, f = DF();
  const c = opts.client || null;
  dform = { kind, size: d ? d.size || 'sedan' : c && c.vehicles[0] && c.vehicles[0].size || 'sedan', lines: d ? (d.lines || []).map(l => ({ ...l })) : [] };
  $('#clientList2').innerHTML = [...new Set(S.clients.map(x => x.name).filter(Boolean))].sort().map(n => `<option value="${esc(n)}">`).join('');
  f.date.value = d ? d.date : today();
  f.due.value = d ? d.due || '' : kind === 'quote' ? ymd(addDays(new Date(), S.settings.biz.quoteDays || 14)) : today();
  $('#dueField').firstElementChild.textContent = kind === 'quote' ? 'Good until' : 'Due';
  f.client.value = d ? (clientById(d.clientId) || {}).name || d.client || '' : c ? c.name : '';
  f.vehicle.value = d ? d.vehicle || '' : c && c.vehicles.length === 1 ? c.vehicles[0].desc : '';
  f.discount.value = d && d.discount ? d.discount : '';
  f.notes.value = d ? d.notes || '' : '';
  $('#docTitle').textContent = d ? DOC_LABEL[kind] + ' ' + d.number : 'New ' + DOC_LABEL[kind].toLowerCase();
  $('#docStatus').innerHTML = docStatusLine(d);
  $('#docActions').innerHTML = docActions(d);
  $('#delDoc').hidden = !d;
  refreshDocSheet();
  openSheet('#docSheet');
}
function readDoc() {
  const f = DF(), old = editingDoc;
  const lines = dform.lines.map(l => ({ id: l.id, desc: String(l.desc || '').trim(), qty: num(l.qty) || (l.qty === 0 ? 0 : 1), price: num(l.price), ...(l.svc ? { svc: l.svc } : {}) })).filter(l => l.desc || l.price);
  const d = {
    ...(old || {}), id: old ? old.id : uid(), kind: dform.kind, number: old ? old.number : '', createdAt: old ? old.createdAt : now(), updatedAt: now(),
    date: f.date.value || today(), due: f.due.value, client: f.client.value.trim(), clientId: '', vehicle: f.vehicle.value.trim(), size: dform.size,
    lines, discount: num(f.discount.value), notes: f.notes.value.trim(), status: old ? old.status : 'draft'
  };
  return d;
}
function commitDoc(quiet) {
  const d = readDoc();
  if (!d.lines.length) { toast('Add at least one line first.'); return null; }
  if (!d.number) d.number = nextNumber(d.kind);
  const c = ensureClient(d.client, d.vehicle, d.size);
  if (c) { d.clientId = c.id; d.client = c.name; }
  const i = S.docs.findIndex(x => x.id === d.id);
  if (i >= 0) S.docs[i] = d; else S.docs.push(d);
  editingDoc = d; persist();
  return d;
}
function saveDoc(e) {
  e.preventDefault();
  const isNew = !editingDoc, d = commitDoc(); if (!d) return;
  if (isNew) { openDoc(d); toast(DOC_LABEL[d.kind] + ' ' + d.number + ' saved. You can preview and share it now.'); render(); return; }
  closeSheet(); render(); toast(DOC_LABEL[d.kind] + ' ' + d.number + ' saved');
}
function setStatus(st, extra) {
  const d = commitDoc(); if (!d) return null;
  Object.assign(d, { status: st, updatedAt: now() }, extra || {}); persist(); openDoc(d); render(); return d;
}
function deleteDoc() {
  const d = editingDoc; if (!d) return;
  S.docs = S.docs.filter(x => x.id !== d.id); persist(); closeSheet(); render();
  toast(DOC_LABEL[d.kind] + ' deleted', 'Undo', () => { S.docs.push(d); persist(); render(); });
}
function addFromList(v) {
  if (!v) return;
  const [t, id] = v.split(':');
  if (t === 's') { const s = S.settings.services.find(x => x.id === id); if (s) dform.lines.push({ id: uid(), desc: s.name, qty: 1, price: svcPrice(s, dform.size) ?? '', svc: s.id, auto: true }); }
  else { const a = S.settings.addons.find(x => x.id === id); if (a) dform.lines.push({ id: uid(), desc: a.name, qty: 1, price: a.price || 0 }); }
  $('#addFromList').value = ''; lineRows(); docTotalLive();
}
function setDocSize(size) {
  dform.size = size;
  dform.lines.forEach(l => { if (l.svc && l.auto) { const s = S.settings.services.find(x => x.id === l.svc); const p = s && svcPrice(s, size); if (p != null) l.price = p; } });
  refreshDocSheet();
}
function quoteToInvoice() {
  const q = commitDoc(); if (!q) return;
  const inv = { id: uid(), kind: 'invoice', number: nextNumber('invoice'), createdAt: now(), updatedAt: now(), date: today(), due: today(), client: q.client, clientId: q.clientId, vehicle: q.vehicle, size: q.size,
    lines: q.lines.map(l => ({ ...l, id: uid() })), discount: q.discount, notes: q.notes, status: 'draft', quoteId: q.id };
  S.docs.push(inv); Object.assign(q, { status: 'invoiced', invoiceId: inv.id, updatedAt: now() }); persist(); render();
  openDoc(inv); toast('Invoice ' + inv.number + ' made from quote ' + q.number);
}
function jobForDoc(d, method) {
  const first = d.lines[0] || { desc: 'Detail', price: 0, qty: 1 };
  const svc = S.settings.services.find(s => s.id === first.svc) || S.settings.services.find(s => norm(s.name) === norm(first.desc));
  const j = { id: uid(), createdAt: now(), updatedAt: now(), date: d.date, client: d.client, clientId: d.clientId, vehicle: d.vehicle, size: d.size,
    serviceId: svc ? svc.id : '', serviceName: first.desc || (svc && svc.name) || 'Detail',
    addons: d.lines.slice(1).map(l => ({ id: uid(), name: l.desc + (l.qty > 1 ? ' ×' + l.qty : ''), price: lineAmt(l) })),
    amount: docTotal(d), tip: 0, method: method || '', saved: 0, notes: 'From invoice ' + d.number, invoiceId: d.id };
  return j;
}
function openPay(given) {
  const d = given || commitDoc(); if (!d) return;
  payingDoc = d;
  const f = $('#payForm').elements;
  $('#payWhat').textContent = `${DOC_LABEL[d.kind]} ${d.number}${d.client ? ' for ' + d.client : ''}, ${money(docTotal(d))}.`;
  f.date.value = today();
  payMethod = d.paidMethod || '';
  payChips();
  const linked = d.jobId && S.jobs.some(j => j.id === d.jobId);
  f.addJob.checked = !linked; f.addJob.closest('label').hidden = !!linked;
  $('#payJobNote').textContent = linked ? 'This invoice is already in your jobs, so your earnings count it once.' : 'Leave this on unless you already logged this job yourself.';
  openSheet('#paySheet');
}
let payMethod = '';
function payChips() { $('#payMethods').innerHTML = METHODS.map(m => `<button type="button" class="chip${payMethod === m ? ' on' : ''}" data-pmethod="${esc(m)}">${esc(m)}</button>`).join(''); }
function savePay(e) {
  e.preventDefault();
  const d = payingDoc; if (!d) return;
  const f = $('#payForm').elements;
  Object.assign(d, { status: 'paid', paidDate: f.date.value || today(), paidMethod: payMethod, updatedAt: now() });
  let added = false;
  if (f.addJob.checked && !(d.jobId && S.jobs.some(j => j.id === d.jobId))) {
    const j = jobForDoc(d, payMethod); S.jobs.push(j); d.jobId = j.id; d.madeJob = true; added = true;
  } else if (d.jobId) { const j = S.jobs.find(x => x.id === d.jobId); if (j && !j.method && payMethod) { j.method = payMethod; j.updatedAt = now(); } }
  persist(); closeSheet(); render();
  toast(added ? `${d.number} paid and added to your jobs: ${money(docTotal(d))}` : `${d.number} marked paid`);
  sfx('coin'); burst((window.innerWidth || 375) / 2, (window.innerHeight || 700) - 170, 18, .6);
  tearOff(d, 'Paid');
  askPersist();
}
async function unpayDoc() {
  const d = commitDoc(); if (!d) return;
  const j = d.jobId && S.jobs.find(x => x.id === d.jobId);
  if (j && d.madeJob && await confirmBox('Also remove the job this invoice added to your earnings?', 'Remove job')) { S.jobs = S.jobs.filter(x => x.id !== j.id); d.jobId = ''; d.madeJob = false; }
  setStatus('sent', { paidDate: '', paidMethod: '' });
}
function invoiceFromJob() {
  const j = editingJob; if (!j) return;
  const have = S.docs.find(d => d.jobId === j.id && d.kind === 'invoice');
  if (have) { openDoc(have); return; }
  const adds = (j.addons || []).map(a => ({ id: uid(), desc: a.name, qty: 1, price: a.price || 0 }));
  const addSum = sum(adds, lineAmt), amt = j.amount || 0;
  const lines = addSum <= amt ? [{ id: uid(), desc: jobService(j) + (j.size ? ' (' + sizeName(j.size) + ')' : ''), qty: 1, price: r2(amt - addSum), ...(j.serviceId ? { svc: j.serviceId } : {}) }, ...adds]
    : [{ id: uid(), desc: [jobService(j), ...adds.map(a => a.desc)].join(', '), qty: 1, price: amt }];
  const paid = amt > 0;
  const d = { id: uid(), kind: 'invoice', number: nextNumber('invoice'), createdAt: now(), updatedAt: now(), date: j.date, due: j.date, client: j.client, clientId: j.clientId, vehicle: j.vehicle, size: j.size,
    lines, discount: 0, notes: '', status: paid ? 'paid' : 'draft', paidDate: paid ? j.date : '', paidMethod: paid ? j.method || '' : '', jobId: j.id, madeJob: false };
  S.docs.push(d); persist(); render(); openDoc(d);
  toast((paid ? 'Paid receipt ' : 'Invoice ') + d.number + ' made from this job');
}

/* preview, share, print */
const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z"/></svg>';
function paperHtml(d) {
  const b = S.settings.biz, c = clientById(d.clientId) || {};
  const label = d.kind === 'quote' ? 'QUOTE' : d.status === 'paid' ? 'RECEIPT' : 'INVOICE';
  const contact = [b.phone, b.email, b.site].filter(Boolean).map(esc).join('<br>');
  const showQty = d.lines.some(l => Number(l.qty) !== 1);
  const rows = d.lines.map(l => `<tr><td>${esc(l.desc)}</td>${showQty ? `<td class="n">${esc(l.qty)}</td>` : ''}<td class="n">${money(lineAmt(l))}</td></tr>`).join('');
  const dueLabel = d.kind === 'quote' ? 'Good until' : 'Due';
  return `<div class="ph"><div class="pb">${SPARK}<div><b>${esc(b.name || 'Spring Cleaning')}</b><small>${contact}</small></div></div>
    <div class="pk"><b>${label}</b><span>${esc(d.number)}</span><span>${esc(longDate(d.date))}</span>${d.due && d.status !== 'paid' ? `<span>${dueLabel} ${esc(longDate(d.due))}</span>` : ''}</div></div>
    <div class="pto"><div><small>${d.kind === 'quote' ? 'PREPARED FOR' : 'BILL TO'}</small>${esc(d.client || '')}${c.phone ? '<br>' + esc(c.phone) : ''}${c.email ? '<br>' + esc(c.email) : ''}</div>
    <div><small>VEHICLE</small>${esc(d.vehicle || '')}${d.size ? '<br>' + esc(sizeName(d.size)) : ''}</div></div>
    <table><thead><tr><th>Item</th>${showQty ? '<th class="n">Qty</th>' : ''}<th class="n">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="ptot">${d.discount ? `<div><span>Subtotal</span><span>${money(docSub(d))}</span></div><div><span>Discount</span><span>−${money(d.discount)}</span></div>` : ''}
    <div class="grand"><span>${d.status === 'paid' ? 'Paid' : 'Total'}</span><span>${money(docTotal(d))}</span></div></div>
    ${d.status === 'paid' ? `<div class="stamp">PAID ${esc(longDate(d.paidDate || d.date))}${d.paidMethod ? ' · ' + esc(d.paidMethod.toUpperCase()) : ''}</div>` : ''}
    ${d.notes ? `<div class="pnote">${esc(d.notes)}</div>` : ''}
    ${d.kind === 'invoice' && d.status !== 'paid' && b.pay ? `<div class="pnote"><b>How to pay</b><br>${esc(b.pay)}</div>` : ''}
    ${b.footer ? `<div class="pfoot">${esc(b.footer)}</div>` : ''}`;
}
function docText(d) {
  const b = S.settings.biz, label = d.kind === 'quote' ? 'Quote' : d.status === 'paid' ? 'Receipt' : 'Invoice';
  const out = [b.name || 'Spring Cleaning', `${label} ${d.number} · ${longDate(d.date)}`, ''];
  if (d.client || d.vehicle) out.push('For: ' + [d.client, d.vehicle].filter(Boolean).join(' · '), '');
  d.lines.forEach(l => out.push(`${l.desc}${Number(l.qty) !== 1 ? ' ×' + l.qty : ''}: ${money(lineAmt(l))}`));
  if (d.discount) out.push('Discount: −' + money(d.discount));
  out.push((d.status === 'paid' ? 'Paid: ' : 'Total: ') + money(docTotal(d)));
  if (d.status === 'paid') out.push('Paid ' + longDate(d.paidDate || d.date) + (d.paidMethod ? ' by ' + d.paidMethod : '') + '. Thank you!');
  else if (d.due) out.push((d.kind === 'quote' ? 'Good until ' : 'Due ') + longDate(d.due));
  if (d.notes) out.push('', d.notes);
  if (d.kind === 'invoice' && d.status !== 'paid' && b.pay) out.push('', 'How to pay: ' + b.pay);
  const contact = [b.phone, b.email, b.site].filter(Boolean).join(' · ');
  if (b.footer || contact) out.push('', [b.footer, contact].filter(Boolean).join('\n'));
  return out.join('\n');
}
function docLabel(d) { return d.kind === 'quote' ? 'Quote' : d.status === 'paid' ? 'Receipt' : 'Invoice'; }
function previewDoc() {
  const d = editingDoc && !$('#docSheet').hidden ? commitDoc() : editingDoc; if (!d) return;
  $('#paper').innerHTML = paperHtml(d);
  const c = clientById(d.clientId) || {}, text = docText(d), subject = `${docLabel(d)} ${d.number} from ${S.settings.biz.name || 'Spring Cleaning'}`;
  const st = $('#sendText'), sm = $('#sendMail');
  st.href = smsTo(c.phone || '', text); sm.href = mailTo(c.email || '', subject, text);
  const to = c.phone && c.email ? firstName(d.client) : c.phone || c.email || '';
  $('#sendTo').textContent = to ? `Opens Messages or Mail with it filled in, addressed to ${to}. Nothing goes out until you press Send there.`
    : 'Opens Messages or Mail with it filled in. Add who it goes to, then press Send. Save a phone or email on the client and it fills in next time.';
  openSheet('#previewSheet'); render();
}
async function shareDoc() {
  const d = editingDoc; if (!d) return;
  const text = docText(d), title = (d.kind === 'quote' ? 'Quote ' : 'Invoice ') + d.number;
  let shared = false;
  if (navigator.share) {
    try { await navigator.share({ title, text }); shared = true; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  if (!shared) {
    try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a text or email to your client.'); } catch (e) { toast('Sharing isn\'t available on this screen. Try Print or save PDF.'); return; }
  }
  tearOff(d, d.status === 'paid' ? 'Paid' : 'Sent');
  if (d.status === 'draft') toast(shared ? 'If you sent it, mark it as sent.' : 'Copied. If you send it, mark it as sent.', 'Mark sent', () => { Object.assign(d, { status: 'sent', updatedAt: now() }); persist(); render(); });
}

/* ---------- bookings (pasted from the booking desk) ---------- */
let jobKind = null, editingBooking = null, pendingBooking = null, parsed = [];
let bform = { size: 'sedan', addons: [] };
const bookingById = id => S.bookings.find(b => b.id === id);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function time12(t) { if (!t) return ''; const [h, m] = t.split(':').map(Number); return ((h % 12) || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' AM' : ' PM'); }
const bookingKey = b => [b.date, b.time || '', norm(b.client)].join('|');
const activeBookings = () => S.bookings.filter(b => b.status === 'booked');
function dayLabel(s) {
  const t = today(), tm = ymd(addDays(new Date(), 1));
  return s === t ? 'Today' : s === tm ? 'Tomorrow' : shortDate(s);
}
function bookingPrice(b) {
  if (b.price) return b.price;
  const s = S.settings.services.find(x => x.id === b.serviceId);
  const base = s ? (s.prices[b.size || 'sedan'] ?? s.prices.sedan ?? 0) : 0;
  return r2((base || 0) + sum((b.addonIds || []).map(id => S.settings.addons.find(a => a.id === id)).filter(Boolean), a => a.price || 0));
}
function bookingRow(b) {
  const svc = b.serviceName || svcName(b.serviceId);
  const sub = [svc, b.vehicle, b.address].filter(Boolean).join(' · ');
  const p = bookingPrice(b);
  return `<button class="job" data-booking="${esc(b.id)}"><b>${b.time ? `<span class="when">${esc(time12(b.time))}</span>` : ''}${esc(b.client || 'No name')}${b.status === 'cancelled' ? '<span class="badge cancel">Cancelled</span>' : ''}</b><span class="amt">${p ? money(p) : ''}</span><span class="sub">${esc(sub || 'No details yet')}</span></button>`;
}
const byWhen = (a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99');
function renderUpcoming() {
  const desk = safeUrl(S.settings.biz.desk);
  $('#deskLink').innerHTML = desk ? `<a href="${esc(desk)}" target="_blank" rel="noopener">Open my booking desk</a>` : '';
  const q = norm($('#search').value);
  let list = activeBookings();
  if (q) list = list.filter(b => norm([b.client, b.vehicle, b.address, b.serviceName, b.notes, b.phone].join(' ')).includes(q));
  list.sort(byWhen);
  const t = today(), late = list.filter(b => b.date < t), next = list.filter(b => b.date >= t);
  if (!list.length) { $('#upList').innerHTML = `<div class="empty" style="margin-top:12px">${q ? 'No bookings match that search.' : 'No bookings coming up. Copy them from your booking desk and tap <b>Paste from booking desk</b>, or add one by hand.'}</div>`; return; }
  const groups = {}; next.forEach(b => (groups[b.date] ||= []).push(b));
  $('#upList').innerHTML = (late.length ? `<div class="dayh late">Not marked done yet<span>${late.length}</span></div><div class="list">${late.map(bookingRow).join('')}</div>` : '') +
    Object.keys(groups).map(d => `<div class="dayh">${esc(dayLabel(d))}<span>${groups[d].length} · ${money(sum(groups[d], bookingPrice))}</span></div><div class="list">${groups[d].map(bookingRow).join('')}</div>`).join('');
}
function renderUpCard() {
  const t = today(), list = activeBookings().filter(b => b.date >= t).sort(byWhen), late = activeBookings().filter(b => b.date < t);
  const card = $('#upCard'); card.hidden = !list.length && !late.length;
  if (card.hidden) return;
  const todays = list.filter(b => b.date === t), show = (todays.length ? todays : list).slice(0, 3);
  const head = todays.length ? `Today · ${todays.length} ${todays.length === 1 ? 'booking' : 'bookings'}` : list.length ? 'Next booking' : 'Bookings to wrap up';
  const ckRow = b => { const ch = checkForBooking(b), cc = ch && checkCounts(ch); return `<div class="duerow">${bookingRow(b)}<div class="mini">${b.date === today() && !tmr() ? `<button type="button" class="tmini" data-act="startTimer" data-bid="${esc(b.id)}">Start job</button>` : ''}<button type="button" class="ckmini" data-act="openCheck" data-bid="${esc(b.id)}">${ckDots(ch)}${cc && cc.any ? 'Car checklist · ' + esc(cc.short) : 'Start the car checklist'}</button></div>${bookingWarnShort(b)}</div>`; };
  card.innerHTML = `<h3 style="margin:0">${esc(head)}</h3><div class="duelist">${show.map(b => (todays.length ? ckRow(b) : `<div class="muted small" style="margin:2px 2px -4px">${esc(dayLabel(b.date))}</div>` + bookingRow(b))).join('')}</div>` +
    (late.length ? `<p class="small" style="margin:10px 0 0"><a href="#jobs" data-act="showUp">${late.length} past ${late.length === 1 ? 'booking isn\'t' : 'bookings aren\'t'} marked done yet</a></p>` : '');
}
function safeUrl(u) { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } }

/* ---------- car checklist ---------- */
/* A checklist is { id, bookingId, jobId, clientId, client, vehicle, size, pkg, parts: { partId: 'gold' | 'green' }, dirt: { partId: 'light' | 'med' | 'heavy' } }.
   Parts that aren't started are left out, so the same record can later be shown read-only to the client. */
let curCheck = null, checkBack = null, ckView = '3d', ckSide = 'inside', car3d = null, carIn = null, lastPart = '', ckOpen = new Set();
const checkForBooking = b => S.checks.find(c => c.bookingId === b.id) || (b.jobId && S.checks.find(c => c.jobId === b.jobId)) || null;
const checkForJob = j => S.checks.find(c => c.jobId === j.id) || (() => { const b = S.bookings.find(x => x.jobId === j.id); return b ? S.checks.find(c => c.bookingId === b.id) : null; })() || null;
const DIRT_KEYS = ['light', 'med', 'heavy'];
function guessPkg(name) { name = String(name || '').toLowerCase(); return /refresh/.test(name) ? 'refresh' : /maint/.test(name) ? 'maint' : 'full'; }
const pkgOf = ch => HBCar.PKG[ch && ch.pkg] ? ch.pkg : 'full';
const pkgParts = ch => HBCar.PKG[pkgOf(ch)].parts;
const inPkg = (ch, id) => pkgParts(ch).includes(id);
function checkCounts(ch) {
  const list = pkgParts(ch), parts = ch ? ch.parts : {}, all = list.length;
  const green = list.filter(p => parts[p] === 'green').length, gold = list.filter(p => parts[p] === 'gold').length;
  return { all, green, gold, any: green + gold > 0, short: green === all ? 'all done' : `${green} of ${all} done${gold ? ', ' + gold + ' almost' : ''}` };
}
function ckDots(ch) {
  const c = checkCounts(ch), w = n => (n / c.all * 100).toFixed(1);
  return `<span class="ckpie" aria-hidden="true"><i class="g" style="width:${w(c.green)}%"></i><i class="y" style="width:${w(c.gold)}%"></i></span>`;
}
/* what the drawings show: the part's state, or 'off' when this package leaves it out */
function viewStates(ch) {
  const pk = pkgParts(ch), out = {};
  for (const p of HBCar.PARTS) out[p.id] = pk.includes(p.id) ? ch.parts[p.id] : 'off';
  return out;
}
const nextPart = ch => HBCar.ORDER.find(p => inPkg(ch, p) && ch.parts[p] !== 'green') || '';
const sectionOf = id => HBCar.SECTIONS.find(s => s.parts.includes(id));
const stateWord = s => s === 'green' ? 'Done' : s === 'gold' ? 'Almost done' : 'Not started';
function openCheck(src, back) {
  const b = src.booking, j = src.job;
  let ch = b ? checkForBooking(b) : checkForJob(j);
  if (!ch) {
    const from = b || j, c = clientById(from.clientId);
    ch = { id: uid(), bookingId: b ? b.id : (S.bookings.find(x => x.jobId === j.id) || {}).id || '', jobId: j ? j.id : b.jobId || '', clientId: from.clientId || '', client: (c && c.name) || from.client || '', vehicle: from.vehicle || '', size: from.size || '',
      pkg: guessPkg(from.serviceName || svcName(from.serviceId)), parts: {}, dirt: {}, createdAt: now(), updatedAt: now(), fresh: true };
  }
  ch.dirt ||= {}; if (!HBCar.PKG[ch.pkg]) ch.pkg = 'full';
  curCheck = ch; checkBack = back || null; lastPart = ''; ckOpen = new Set();
  const np = nextPart(ch); if (np) ckOpen.add(sectionOf(np).id);
  ckSide = np && sectionOf(np).side === 'outside' ? 'outside' : 'inside';
  $('#checkBack').hidden = !back;
  const get = () => curCheck ? viewStates(curCheck) : {};
  if (!car3d) { car3d = HBCar.attach3D($('#car3d'), get); carIn = HBCar.attachInside($('#carIn'), get); }
  else { car3d.reset(); carIn.reset(); }
  openSheet('#checkSheet');
  renderCheck();
}
function partRow(ch, id) {
  const s = ch.parts[id], d = ch.dirt[id], on = inPkg(ch, id);
  return `<div class="ckrow2${on ? '' : ' off'}${lastPart === id ? ' last' : ''}"><button type="button" class="ckname" data-part="${id}"><i class="ckdot ${s || ''}"></i><span>${esc(HBCar.LABEL[id])}</span></button>` +
    (on ? `<span class="ckdirt" role="group" aria-label="How dirty">${DIRT_KEYS.map(k => `<button type="button" class="${d === k ? 'on ' + k : ''}" data-dirt="${k}" data-dpart="${id}" aria-pressed="${d === k}">${HBCar.DIRT[k].name[0]}</button>`).join('')}</span>` : '<span class="muted small">Not in package</span>') + '</div>' +
    (on && s !== 'green' && stepOf(id, d) ? `<p class="ckrowstep"><b>${esc((d ? HBCar.DIRT[d].name : 'Medium'))}:</b> ${esc(stepOf(id, d).text)}</p>` : '');
}
function renderCheck() {
  ckWatch(curCheck, true);
  const ch = curCheck; if (!ch) return;
  const c = checkCounts(ch), vs = viewStates(ch);
  $('#checkTitle').textContent = ch.client ? firstName(ch.client) + "'s car" : 'Car checklist';
  $('#checkSub').textContent = [ch.vehicle, sizeName(ch.size)].filter(Boolean).join(' · ') || 'Tap a part once when it\'s almost done, and again when it\'s done.';
  $('#checkCount').textContent = c.green === c.all ? 'Every part is done' : `${c.green} of ${c.all} done` + (c.gold ? ` · ${c.gold} almost` : '');
  $('#checkBar').innerHTML = `<i class="g" style="width:${(c.green / c.all * 100).toFixed(1)}%"></i><i class="y" style="width:${(c.gold / c.all * 100).toFixed(1)}%"></i>`;
  $('#ckPkg').innerHTML = Object.entries(HBCar.PKG).map(([k, p]) => `<button type="button" class="chip${pkgOf(ch) === k ? ' on' : ''}" data-pkg="${k}">${esc(p.name)}</button>`).join('');
  document.querySelectorAll('#checkSeg button').forEach(x => x.classList.toggle('on', x.dataset.cv === ckView));
  document.querySelectorAll('#ckSide button').forEach(x => x.classList.toggle('on', x.dataset.side === ckSide));
  const is3d = ckView === '3d', out = ckSide === 'outside';
  /* svg elements have no .hidden property in Safari, so set the attribute itself */
  const show = (sel, on) => $(sel).toggleAttribute('hidden', !on);
  show('#car3d', is3d && out); show('#carIn', is3d && !out); show('#carFlat', !is3d && out); show('#carCabin', !is3d && !out);
  $('#ckViews').hidden = !(is3d && out); $('#ckViewsIn').hidden = !(is3d && !out);
  $('#ckHint').textContent = is3d ? (out ? 'Drag to turn the car. Tap a part: once for gold, again for green.' : 'Drag to look around. Tap a part: once for gold, again for green.') : 'Tap a part, or open a section below.';
  if (is3d) (out ? car3d : carIn).redraw(); else if (out) HBCar.drawFlat($('#carFlat'), vs); else HBCar.drawCabin($('#carCabin'), vs);
  // the part you just tapped, with its dirt level
  if (lastPart) {
    const st = ch.parts[lastPart], d = ch.dirt[lastPart];
    $('#ckLast').innerHTML = `<div class="cklasthead"><b>${esc(HBCar.LABEL[lastPart])}</b><span class="ckstate ${st || 'none'}">${stateWord(st)}</span></div>
      <div class="ckdirt big" role="group" aria-label="How dirty was it">${DIRT_KEYS.map(k => `<button type="button" class="${d === k ? 'on ' + k : ''}" data-dirt="${k}" data-dpart="${lastPart}" aria-pressed="${d === k}">${HBCar.DIRT[k].name}</button>`).join('')}</div>
      ${stepHtml(lastPart, d || 'med', (d ? HBCar.DIRT[d].name : 'Medium') + ' steps')}${d ? '' : '<p class="muted small">How dirty is it? Pick a level for the right steps, and it counts the product you use.</p>'}`;
  } else $('#ckLast').innerHTML = '';
  // what to do next, in your order
  const np = nextPart(ch), ns = np && sectionOf(np);
  $('#ckNext').innerHTML = np ? `<div><span class="muted small">Next up</span><b>${esc(HBCar.LABEL[np])}</b><span class="muted small">${esc(ns.tips[0])}</span></div><button type="button" class="ghost" data-act="ckGoNext">Show me</button>` : '<div><b>Every part in this package is done</b><span class="muted small">Nice work.</span></div>';
  // sections with dropdowns, in work order
  const secs = HBCar.SECTIONS.filter(s => s.side === ckSide || s.side === 'both');
  $('#ckSecs').innerHTML = secs.map(s => {
    const pk = s.parts.filter(p => inPkg(ch, p)), g = pk.filter(p => ch.parts[p] === 'green').length, y = pk.filter(p => ch.parts[p] === 'gold').length;
    const tag = !pk.length ? '<span class="muted small">Not in package</span>' : g === pk.length ? '<span class="ckstate green">Done</span>' : `<span class="ckcount">${g}/${pk.length}${y ? ' · ' + y + ' almost' : ''}</span>`;
    return `<details class="cksec${pk.length ? '' : ' off'}" data-sec="${s.id}"${ckOpen.has(s.id) ? ' open' : ''}><summary><span>${esc(s.name)}</span>${tag}</summary>
      <ul class="cktips">${s.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${s.parts.map(p => partRow(ch, p)).join('')}</details>`;
  }).join('');
  $('#ckUse').innerHTML = useBlock(ch);
}
function storeCheck(ch = curCheck) {
  if (!ch) return;
  ch.updatedAt = now();
  if (ch.fresh) { delete ch.fresh; S.checks.push(ch); }
  applyUsage(ch); ckWatch(ch);
  persist(); clearTimeout(storeCheck.t); storeCheck.t = setTimeout(render, 400);
}
function tapPart(id) {
  const ch = curCheck; if (!ch || !HBCar.LABEL[id]) return;
  if (!inPkg(ch, id)) { lastPart = ''; renderCheck(); toast(`${HBCar.LABEL[id]} isn't part of ${HBCar.PKG[pkgOf(ch)].name}. Switch to Full detail at the top to include it.`); return; }
  const next = { undefined: 'gold', gold: 'green', green: undefined }[ch.parts[id]];
  if (next) ch.parts[id] = next; else delete ch.parts[id];
  lastPart = id; const s = sectionOf(id); if (s) ckOpen.add(s.id);
  storeCheck(); renderCheck();
}
function setDirt(id, level) {
  const ch = curCheck; if (!ch || !HBCar.LABEL[id] || !DIRT_KEYS.includes(level)) return;
  if (ch.dirt[id] === level) delete ch.dirt[id]; else ch.dirt[id] = level;
  lastPart = id; storeCheck(); renderCheck();
}
function setPkg(k) {
  const ch = curCheck; if (!ch || !HBCar.PKG[k] || ch.pkg === k) return;
  ch.pkg = k; storeCheck(); renderCheck();
}
function goNext() {
  const ch = curCheck, np = ch && nextPart(ch); if (!np) return;
  const s = sectionOf(np); lastPart = np; ckOpen.add(s.id);
  ckSide = s.side === 'outside' || (s.side === 'both' && np !== 'glass_in' && np !== 'final') ? 'outside' : 'inside';
  renderCheck();
  if (ckView === '3d') { const v = HBCar.viewFor(np), cam = ckSide === 'outside' ? car3d : carIn; if (cam.has(v)) cam.setView(v); }
  else { const el = document.querySelector(`#ckSecs [data-sec="${s.id}"]`); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
function setAllParts(val) {
  const ch = curCheck, before = { ...ch.parts };
  ch.parts = val ? Object.fromEntries(pkgParts(ch).map(p => [p, val])) : {};
  lastPart = ''; storeCheck(); renderCheck();
  toast(val ? 'Every part marked done' : 'Checklist cleared', 'Undo', () => { ch.parts = before; storeCheck(ch); if (curCheck === ch && !$('#checkSheet').hidden) renderCheck(); render(); });
}
function closeCheck() {
  const back = checkBack; curCheck = null; checkBack = null;
  if (back) back(); else closeSheet();
  render();
}

/* booking sheet */
const BF = () => $('#bookForm').elements;
function bookSuggest() {
  const f = BF(), b = { serviceId: f.service.value, size: bform.size, addonIds: bform.addons, price: 0 };
  const p = bookingPrice(b);
  $('#bookSuggest').textContent = p ? 'Price list: ' + money(p) : '';
  f.price.placeholder = p ? money(p).slice(1) : 'From your price list';
}
function refreshBookSheet() {
  $('#bookSizeSeg').innerHTML = SIZES.map(([k, n]) => `<button type="button" class="${bform.size === k ? 'on' : ''}" data-bsize="${k}">${esc(n)}</button>`).join('');
  $('#bookAddons').innerHTML = S.settings.addons.map(a => `<button type="button" class="chip${bform.addons.includes(a.id) ? ' on' : ''}" data-baddon="${esc(a.id)}">${esc(a.name)} +${money(a.price || 0)}</button>`).join('');
  const c = clientByName(BF().client.value), cs = c ? c.vehicles : [];
  $('#bookCarChips').innerHTML = cs.map(v => `<button type="button" class="chip car" data-bcar="${esc(v.id)}">${esc(v.desc)}${v.size ? ' · ' + esc(sizeName(v.size)) : ''}</button>`).join('');
  bookSuggest();
}
function openBooking(b, opts = {}) {
  editingBooking = b || null;
  const f = BF(), c = opts.client || (b && clientById(b.clientId)) || null;
  $('#bookService').innerHTML = `<option value="">Not set</option>` + S.settings.services.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  $('#bookClientList').innerHTML = [...new Set(S.clients.map(x => x.name))].sort().map(n => `<option value="${esc(n)}">`).join('');
  f.date.value = b ? b.date : today(); f.time.value = b ? b.time || '' : '';
  f.client.value = b ? b.client || '' : c ? c.name : '';
  f.phone.value = b ? b.phone || '' : c ? c.phone || '' : ''; f.email.value = b ? b.email || '' : c ? c.email || '' : '';
  f.address.value = b ? b.address || '' : c ? c.area || '' : '';
  f.vehicle.value = b ? b.vehicle || '' : c && c.vehicles.length === 1 ? c.vehicles[0].desc : '';
  f.service.value = b && S.settings.services.some(s => s.id === b.serviceId) ? b.serviceId : '';
  f.price.value = b && b.price ? b.price : ''; f.notes.value = b ? b.notes || '' : '';
  bform = { size: b ? b.size || 'sedan' : c && c.vehicles[0] && c.vehicles[0].size || 'sedan', addons: b ? [...(b.addonIds || [])] : [] };
  $('#bookTitle').textContent = b ? (b.client || 'Booking') : 'New booking';
  $('#delBook').hidden = !b;
  if (b) {
    const links = [b.phone && b.status === 'booked' && `<a class="alt" href="${esc(smsTo(b.phone, confirmText(b)))}">Confirm by text</a>`, b.phone && `<a href="${esc(telHref(b.phone))}">Call</a>`, b.phone && `<a href="${esc(smsHref(b.phone))}">Text</a>`, b.address && `<a href="${esc('https://maps.apple.com/?q=' + encodeURIComponent(b.address))}" target="_blank" rel="noopener">Map</a>`].filter(Boolean).join('');
    $('#bookTop').innerHTML = `<p class="muted" style="margin:8px 0 0">${esc(dayLabel(b.date))}${b.time ? ' at ' + esc(time12(b.time)) : ''}${b.status === 'cancelled' ? ' · Cancelled' : b.status === 'done' ? ' · Done' : ''}${b.serviceName && !S.settings.services.some(s => s.id === b.serviceId) ? ' · Booked as "' + esc(b.serviceName) + '"' : ''}</p>${links ? `<div class="actions">${links}</div>` : ''}`;
    const acts = [];
    if (b.status !== 'cancelled') { const bc = checkForBooking(b), cc = bc && checkCounts(bc); acts.push(`<button type="button" class="ckbtn" data-act="bookingCheck">${cc && cc.any ? 'Car checklist · ' + cc.short : 'Open the car checklist'}</button>`); }
    if (b.status === 'booked' && !tmr()) acts.push(`<button type="button" class="ghost" data-act="startTimer" data-bid="${esc(b.id)}">Start the job timer</button>`);
    if (b.status === 'booked') acts.push(`<button type="button" class="peach" data-act="bookingDone">Done: log the job</button>`, `<button type="button" class="ghost" data-act="bookingQuote">Make a quote</button>`, `<button type="button" class="ghost" data-act="cancelBooking">Client cancelled</button>`);
    else if (b.status === 'done' && b.jobId && S.jobs.some(j => j.id === b.jobId)) acts.push(`<button type="button" class="ghost" data-act="bookingJob">Open the job</button>`);
    else acts.push(`<button type="button" class="ghost" data-act="rebook">Put back on the schedule</button>`);
    $('#bookActions').innerHTML = (b.status === 'booked' ? planBlock(b) : '') + `<div class="docacts">${acts.join('')}</div>`;
  } else { $('#bookTop').innerHTML = ''; $('#bookActions').innerHTML = ''; }
  refreshBookSheet();
  openSheet('#bookSheet');
}
function confirmText(b) {
  const svc = b.serviceName || svcName(b.serviceId), biz = S.settings.biz.name || 'Spring Cleaning';
  const when = parse(b.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) + (b.time ? ' at ' + time12(b.time) : '');
  return `Hi ${firstName(b.client)}, you're booked with ${biz} on ${when}${svc && svc !== 'Other' ? ' for a ' + svc : ''}.${b.address ? ' I\'ll come to ' + b.address + '.' : ''} Reply here if anything changes. See you then!`;
}
function readBooking() {
  const f = BF(), old = editingBooking, svc = S.settings.services.find(s => s.id === f.service.value);
  return { ...(old || {}), id: old ? old.id : uid(), createdAt: old ? old.createdAt : now(), updatedAt: now(), status: old ? old.status : 'booked', source: old ? old.source : 'hand',
    date: f.date.value || today(), time: f.time.value, client: f.client.value.trim(), clientId: '', phone: f.phone.value.trim(), email: f.email.value.trim(), address: f.address.value.trim(),
    vehicle: f.vehicle.value.trim(), size: bform.size, serviceId: svc ? svc.id : '', serviceName: svc ? svc.name : (old && !f.service.value ? old.serviceName || '' : ''), addonIds: [...bform.addons], price: num(f.price.value), notes: f.notes.value.trim() };
}
function linkClient(b) {
  const c = ensureClient(b.client, b.vehicle, b.size);
  if (!c) return;
  b.clientId = c.id; b.client = c.name;
  let ch = false;
  if (b.phone && !c.phone) { c.phone = b.phone; ch = true; }
  if (b.email && !c.email) { c.email = b.email; ch = true; }
  if (b.address && !c.area) { c.area = b.address; ch = true; }
  if (ch) c.updatedAt = now();
}
function commitBooking() {
  const b = readBooking();
  linkClient(b);
  const i = S.bookings.findIndex(x => x.id === b.id);
  if (i >= 0) S.bookings[i] = b; else S.bookings.push(b);
  editingBooking = b; persist(); return b;
}
function saveBooking(e) {
  e.preventDefault();
  const isNew = !editingBooking, b = commitBooking();
  closeSheet(); render(); toast(isNew ? `Booked: ${b.client || 'booking'}, ${dayLabel(b.date)}${b.time ? ' at ' + time12(b.time) : ''}` : 'Booking updated');
}
function deleteBooking() {
  const b = editingBooking; if (!b) return;
  S.bookings = S.bookings.filter(x => x.id !== b.id); persist(); closeSheet(); render();
  toast('Booking deleted', 'Undo', () => { S.bookings.push(b); persist(); render(); });
}
function bookingStatus(st) { const b = commitBooking(); b.status = st; b.updatedAt = now(); persist(); closeSheet(); render(); return b; }
function bookingDone() {
  const b = commitBooking();
  closeSheet();
  openJob(null, clientById(b.clientId));
  const f = F();
  f.date.value = b.date <= today() ? b.date : today();
  f.client.value = b.client; f.vehicle.value = b.vehicle || f.vehicle.value;
  if (b.serviceId && S.settings.services.some(s => s.id === b.serviceId)) f.service.value = b.serviceId;
  if (b.notes) f.notes.value = b.notes;
  form.size = b.size || form.size; form.addons = (b.addonIds || []).filter(id => S.settings.addons.some(a => a.id === id));
  if (b.price) { f.amount.value = b.price; form.amountTouched = true; } else form.amountTouched = false;
  refreshCars(); refreshSheet();
  pendingBooking = b;
  $('#sheetTitle').textContent = 'Log the finished job';
}

/* reading pasted bookings */
const LABELS = [
  ['client', /^(customer|client|full name|name|booked by|contact)\b/i],
  ['phone', /^(phone|mobile|cell|tel|telephone|phone number)\b/i],
  ['email', /^(e-?mail|email address)\b/i],
  ['address', /^(address|location|service address|where|street)\b/i],
  ['vehicle', /^(vehicle|car|make|model|year\/make\/model|vehicle info)\b/i],
  ['size', /^(vehicle size|size|vehicle type|type of vehicle)\b/i],
  ['service', /^(service|package|services|detail type|what)\b/i],
  ['addons', /^(add-?ons?|extras?|upgrades?|options)\b/i],
  ['date', /^(date|day|appointment date|appointment|when|scheduled(?: for)?)\b/i],
  ['time', /^(time|start time|arrival|arrival time|time slot|slot)\b/i],
  ['notes', /^(notes?|comments?|message|instructions|details|special requests?)\b/i],
  ['price', /^(price|total|amount|estimate|quote|cost)\b/i]
];
function labelOf(line) {
  const m = line.match(/^([A-Za-z][A-Za-z \/-]{1,30}?)\s*:\s*(.*)$/) || line.match(/^([A-Za-z][A-Za-z \/]{1,30}?)\s+[-–—]\s+(.*)$/);
  if (!m) return null;
  for (const [k, re] of LABELS) if (re.test(m[1].trim())) return [k, m[2].trim()];
  return null;
}
const IGNORE_DATE = /^(booked|created|submitted|received|requested|placed|updated|paid)\b.*\b(on|at)\b/i;
function findDate(s, ref) {
  ref = ref || new Date(); s = String(s);
  const fix = (y, mo, d) => { if (mo < 1 || mo > 12 || d < 1 || d > 31) return null; const x = new Date(y, mo - 1, d); return x.getMonth() === mo - 1 ? ymd(x) : null; };
  const guessYear = (mo, d) => { const y = ref.getFullYear(); const x = new Date(y, mo - 1, d); return (ref - x) / 864e5 > 60 ? y + 1 : y; };
  let m = s.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/); if (m) return fix(+m[1], +m[2], +m[3]);
  m = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/); if (m) { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : guessYear(+m[1], +m[2]); return fix(y, +m[1], +m[2]); }
  m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(20\d{2}))?/i);
  if (m) { const mo = MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1; return fix(m[3] ? +m[3] : guessYear(mo, +m[2]), mo, +m[2]); }
  m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s*(20\d{2}))?/i);
  if (m) { const mo = MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)) + 1; return fix(m[3] ? +m[3] : guessYear(mo, +m[1]), mo, +m[1]); }
  if (/\btoday\b/i.test(s)) return ymd(ref);
  if (/\btomorrow\b/i.test(s)) return ymd(addDays(ref, 1));
  return null;
}
function findTime(s) {
  let m = String(s).match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?\b/i);
  if (m) { let h = +m[1] % 12; if (/p/i.test(m[3])) h += 12; const mi = +(m[2] || 0); if (h < 24 && mi < 60) return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0'); }
  m = String(s).match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m) return String(+m[1]).padStart(2, '0') + ':' + m[2];
  if (/\bnoon\b/i.test(s)) return '12:00';
  return '';
}
const PHONE = /(\+?1[\s.-]?)?\(?\b(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
function sizeFrom(s) {
  if (/\b(3|three)[\s-]?row|third[\s-]row|minivan|\b[78][\s-]?seat|suburban|yukon xl|expedition|sequoia|odyssey|sienna|pacifica|navigator|escalade/i.test(s)) return 'three';
  if (/\b(2|two)[\s-]?row|\bsuv\b|\btruck\b|pickup|crossover|f-?150|silverado|tacoma|rav4|cr-?v|tahoe|4runner|wrangler|jeep|explorer/i.test(s)) return 'two';
  if (/\bsedan|coupe|hatchback|compact|civic|corolla|camry|accord|altima|model 3|mustang/i.test(s)) return 'sedan';
  return '';
}
function splitBlocks(text) {
  const lines = String(text).replace(/\r/g, '').replace(/ /g, ' ').split('\n').map(l => l.trim());
  const blocks = []; let cur = [], hasDate = false, hasName = false;
  const flush = () => { if (cur.length) blocks.push(cur); cur = []; hasDate = false; hasName = false; };
  for (const line of lines) {
    if (!line) { if (cur.length && hasDate && (hasName || cur.length > 2)) flush(); continue; }
    const lab = labelOf(line), isDate = !IGNORE_DATE.test(line) && (lab ? lab[0] === 'date' && !!findDate(lab[1]) : !!findDate(line));
    if ((isDate && hasDate) || (lab && lab[0] === 'client' && hasName)) flush();
    cur.push(line);
    if (isDate) hasDate = true;
    if (lab && lab[0] === 'client') hasName = true;
  }
  flush();
  return blocks;
}
function parseBlock(lines, ref) {
  if (lines.length <= 2 && lines.some(l => /\t|\s\|\s|\s·\s/.test(l))) lines = lines.flatMap(l => l.split(/\t+|\s+\|\s+|\s+·\s+/)).map(x => x.trim()).filter(Boolean);
  const b = { date: '', time: '', client: '', phone: '', email: '', address: '', vehicle: '', size: '', serviceId: '', serviceName: '', addonIds: [], price: 0, notes: '' };
  const all = lines.join('\n'), used = new Set();
  lines.forEach((line, i) => {
    const lab = labelOf(line); if (!lab) return;
    const [k, v] = lab; if (!v) return; used.add(i);
    if (k === 'date') { b.date ||= findDate(v, ref) || ''; b.time ||= findTime(v); }
    else if (k === 'time') b.time ||= findTime(v);
    else if (k === 'price') { const m = v.match(/(\d+(?:\.\d{1,2})?)/); if (m) b.price = num(m[1]); }
    else if (k === 'size') b.size = sizeFrom(v) || b.size;
    else if (k === 'phone') { const m = v.match(PHONE); b.phone = m ? m[0].trim() : v; }
    else if (k === 'email') { const m = v.match(EMAIL); b.email = m ? m[0] : v; }
    else if (k === 'notes') b.notes = b.notes ? b.notes + '\n' + v : v;
    else if (k === 'service' || k === 'addons') b['_' + k] = (b['_' + k] ? b['_' + k] + ', ' : '') + v;
    else if (!b[k]) b[k] = v;
  });
  if (!b.date) for (const l of lines) { if (IGNORE_DATE.test(l)) continue; const d = findDate(l, ref); if (d) { b.date = d; b.time ||= findTime(l); break; } }
  if (!b.time) for (const l of lines) { if (IGNORE_DATE.test(l) || PHONE.test(l)) continue; const t = findTime(l); if (t) { b.time = t; break; } }
  if (!b.phone) { const m = all.match(PHONE); if (m) b.phone = m[0].trim(); }
  if (!b.email) { const m = all.match(EMAIL); if (m) b.email = m[0]; }
  if (!b.price) { const ms = [...all.matchAll(/\$\s?(\d{1,4}(?:\.\d{2})?)/g)].map(m => +m[1]); const tl = lines.find(l => /total|price|estimate|amount/i.test(l) && /\$/.test(l)); if (tl) { const m = tl.match(/\$\s?(\d{1,4}(?:\.\d{2})?)/); if (m) b.price = +m[1]; } else if (ms.length === 1) b.price = ms[0]; }
  // service and add-ons from the price list names
  const flat = t => ' ' + String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const has = (t, name) => { const n = flat(name); return n.trim().length > 1 && flat(t).includes(n); };
  const svcText = b._service || all, byLen = (a, c) => c.name.length - a.name.length;
  const svc = [...S.settings.services].filter(s => norm(s.name) !== 'other').sort(byLen).find(s => has(svcText, s.name));
  if (svc) { b.serviceId = svc.id; b.serviceName = svc.name; } else if (b._service) b.serviceName = b._service.split(',')[0].trim();
  const addText = (b._addons || '') + '\n' + (b._service || '') + (b._addons || b._service ? '' : all);
  b.addonIds = S.settings.addons.filter(a => has(addText, a.name)).map(a => a.id);
  if (!b.size) b.size = sizeFrom((b.vehicle || '') + ' ' + all) || '';
  // unlabeled guesses
  const plain = lines.map((l, i) => [l, i]).filter(([l, i]) => !used.has(i));
  if (!b.vehicle) { const v = plain.find(([l]) => /\b(19[89]\d|20[0-3]\d)\s+[A-Za-z]/.test(l) && !findDate(l) && !PHONE.test(l)); if (v) { b.vehicle = v[0]; used.add(v[1]); } }
  if (!b.address) { const a = plain.find(([l, i]) => !used.has(i) && (/^\d{2,6}\s+\S+.*\b(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|way|ct|court|pl|place|pkwy|parkway|cir|circle|trl|trail|loop|hwy)\b/i.test(l) || /\b(az|arizona)\s+\d{5}\b/i.test(l))); if (a) { b.address = a[0]; used.add(a[1]); } }
  if (!b.client) {
    const known = [...S.settings.services, ...S.settings.addons].map(x => norm(x.name));
    const n = plain.find(([l, i]) => !used.has(i) && /[A-Za-z]/.test(l) && l.length <= 40 && !findDate(l) && !findTime(l) && !PHONE.test(l) && !EMAIL.test(l) && !/\$|\d{3,}/.test(l) && !known.some(k => norm(l).includes(k)) && !/^(new|upcoming|booking|bookings|appointment|appointments|confirmed|pending|status|details|view|edit|cancel)\b/i.test(l) && l.split(/\s+/).length <= 4);
    if (n) b.client = n[0].replace(/\s*[|·•,]\s*$/, '');
  }
  delete b._service; delete b._addons;
  return b;
}
function tableBlocks(text) {
  const SEP = /\t+|\s+\|\s+/;
  const lines = String(text).replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  const rows = lines.filter(l => SEP.test(l));
  if (rows.length < 2 || rows.length < lines.length * 0.6) return null;
  const cells = rows.map(r => r.split(SEP).map(c => c.trim()));
  const head = !findDate(rows[0]) && cells[0].some(c => labelOf(c + ':')) ? cells.shift() : null;
  return cells.map(cs => cs.map((c, i) => head && head[i] && labelOf(head[i] + ': x') ? head[i] + ': ' + c : c).filter(Boolean));
}
function parseBookings(text, ref) {
  const out = [];
  (tableBlocks(text) || splitBlocks(text)).forEach(bl => { const b = parseBlock(bl, ref); if (b.date && (b.client || b.phone || b.email || b.serviceName || b.vehicle)) out.push(b); });
  return out;
}
function openPaste() {
  parsed = []; $('#pasteText').value = ''; $('#pasteResult').innerHTML = '';
  const desk = safeUrl(S.settings.biz.desk);
  $('#pasteDesk').innerHTML = desk ? `<p style="margin:0 0 8px"><a href="${esc(desk)}" target="_blank" rel="noopener">Open my booking desk</a></p>` : `<p class="muted small" style="margin:0 0 8px">Tip: add your booking desk's address under More to get a button that opens it.</p>`;
  $('#clipBtn').hidden = !(navigator.clipboard && navigator.clipboard.readText);
  openSheet('#pasteSheet');
}
function showParsed() {
  const keys = new Set(S.bookings.map(bookingKey));
  const seen = new Set();
  parsed.forEach(b => { const k = bookingKey(b); b._dupe = keys.has(k) || seen.has(k); b._pick = !b._dupe; seen.add(k); });
  const n = parsed.filter(b => b._pick).length;
  if (!parsed.length) { $('#pasteResult').innerHTML = `<div class="empty" style="margin-top:12px">I couldn't find a booking with a date in that text. Try copying a bit more, so each booking's date and name come along, or add it by hand.</div>`; return; }
  $('#pasteResult').innerHTML = `<h3 class="sp">Found ${parsed.length} ${parsed.length === 1 ? 'booking' : 'bookings'}</h3>` + parsed.map((b, i) => {
    const what = [b.serviceName, b.vehicle, b.size && sizeName(b.size)].filter(Boolean).join(' · ');
    const missing = [!b.client && 'no name', !b.time && 'no time', !b.serviceId && 'service not matched'].filter(Boolean);
    return `<label class="prow-b${b._dupe ? ' dupe' : ''}"><input type="checkbox" data-pick="${i}"${b._pick ? ' checked' : ''}><span><b>${esc(dayLabel(b.date))}${b.time ? ', ' + esc(time12(b.time)) : ''} · ${esc(b.client || 'No name')}</b><span class="muted">${esc(what || 'No service or car found')}${b.price ? ' · ' + money(b.price) : ''}${b.address ? '<br>' + esc(b.address) : ''}</span>${b._dupe ? '<span class="flag">Already in Home Base</span>' : missing.length ? `<span class="flag" style="color:var(--muted)">${esc(missing.join(', '))}</span>` : ''}</span></label>`;
  }).join('') + `<button type="button" class="savebig" data-act="addParsed" id="addParsedBtn"${n ? '' : ' disabled'}>Add ${n} ${n === 1 ? 'booking' : 'bookings'}</button><p class="muted small center">You can fix anything after, by tapping the booking.</p>`;
}
function addParsed() {
  const picks = parsed.filter(b => b._pick);
  picks.forEach(p => { const b = { ...p, id: uid(), createdAt: now(), updatedAt: now(), status: 'booked', source: 'paste' }; delete b._pick; delete b._dupe; if (!b.size) b.size = 'sedan'; linkClient(b); S.bookings.push(b); });
  persist(); closeSheet(); jobKind = 'up'; if (view !== 'jobs') location.hash = '#jobs'; render();
  toast(`Added ${picks.length} ${picks.length === 1 ? 'booking' : 'bookings'}`);
}

/* ---------- confirm + toast ---------- */
function confirmBox(text, yes) {
  return new Promise(res => {
    $('#confirmText').textContent = text; $('#confirmYes').textContent = yes; $('#confirm').hidden = false;
    const done = v => { $('#confirm').hidden = true; res(v); };
    $('#confirmYes').onclick = () => done(true); $('#confirmNo').onclick = () => done(false);
  });
}
let toastTimer;
function toast(text, btn, fn) {
  $('#toastText').textContent = text; const b = $('#toastBtn');
  b.hidden = !btn; b.textContent = btn || ''; b.onclick = () => { $('#toast').hidden = true; fn && fn(); };
  $('#toast').hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').hidden = true, btn === 'Reload' ? 600000 : 5000);
}

/* ---------- 1.17 towels, pickup check and worth owning? ----------
   The math lives in tools.js. Towels sit on the Stock tab, Pickup check on the running job timer,
   and Worth owning? on each tool in the Build list that you don't have yet. */
const T = window.HBTools;
/* 1.18 Running low and the supplies file for Basket (supplies.js, handoff-round2.js). Older test pages load without them. */
const HS = window.HBSupplies || null;
const SWATCH = [['blue', 'Blue', '#2f6fd6'], ['green', 'Green', '#2e9a5a'], ['yellow', 'Yellow', '#e3b51c'], ['red', 'Red', '#d24a3d'], ['orange', 'Orange', '#e57a2b'], ['purple', 'Purple', '#7b55c7'],
  ['pink', 'Pink', '#d9579a'], ['gray', 'Gray', '#8a8f98'], ['white', 'White', '#f2f2f2'], ['black', 'Black', '#2a2a2a']];
const swatchOf = k => SWATCH.find(s => s[0] === k) || SWATCH[7];
const TOWEL_START = [['Glass', 'blue', 2], ['Interior', 'green', 4], ['Paint', 'yellow', 3], ['Wheels and tires', 'red', 2]];
const towels = () => S.towels && Array.isArray(S.towels.piles) && S.towels.piles.length ? S.towels : null;
const pileById = id => (towels() || { piles: [] }).piles.find(p => p.id === id);
const plural0 = (n, a, b) => n + ' ' + (n === 1 ? a : b);
function cleanTowels(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.piles)) return null;
  const w = n => T.whole(n);
  const piles = x.piles.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim()).slice(0, 20).map(p => ({
    id: p.id, name: p.name.slice(0, 40), swatch: SWATCH.some(s => s[0] === p.swatch) ? p.swatch : 'gray', clean: w(p.clean), used: w(p.used), fallback: T.whole(p.fallback, 99),
    per: Object.fromEntries(Object.entries(p.per && typeof p.per === 'object' && !Array.isArray(p.per) ? p.per : {}).filter(([k, v]) => typeof k === 'string' && Number.isFinite(Number(v)) && v !== '' && v !== null).map(([k, v]) => [k, T.whole(v, 99)])),
    ...(HS && HS.pileMark(p) !== null ? { low: HS.pileMark(p) } : {}),
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : now() }));
  if (!piles.length) return null;
  const counted = Object.fromEntries(Object.entries(x.counted && typeof x.counted === 'object' && !Array.isArray(x.counted) ? x.counted : {})
    .filter(([k, v]) => typeof k === 'string' && v && typeof v === 'object' && !Array.isArray(v))
    .map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([, n]) => Number.isFinite(Number(n)) && n > 0).map(([id, n]) => [id, T.whole(n)]))]));
  return { piles, perLoad: T.whole(x.perLoad, 200) || 8, counted, updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : now() };
}
/* the booked jobs in the next 7 days, the same window as the stock warning */
function weekJobs() {
  const t = today(), d = new Date(); d.setDate(d.getDate() + 6); const end = ymd(d);
  return activeBookings().filter(b => b.date >= t && b.date <= end).sort(byWhen);
}
function towelSetup(one) {
  const at = now();
  S.towels = { piles: (one ? [['Towels', 'gray', 8]] : TOWEL_START).map(([name, swatch, n]) => ({ id: uid() + Math.random().toString(36).slice(2, 5), name, swatch, clean: 0, used: 0, fallback: n, per: {}, updatedAt: at })), perLoad: 8, counted: {}, updatedAt: at };
  persist(); renderStock();
  toast('Towels set up. Tap a color to type how many you have.', 'Undo', () => { delete S.towels; persist(); renderStock(); });
}
function towelHeadline(plan, jobs) {
  if (!jobs.length) return { warn: false, line: 'No bookings in the next 7 days.' };
  const ps = towels().piles, short = plan.filter(x => x.gap), wash = plan.filter(x => x.loads);
  const nm = x => (pileById(x.id) || {}).name || 'towels';
  if (short.length) return { warn: true, line: `${plural0(jobs.length, 'job', 'jobs')} in the next 7 days. Even after washing, you're short ${short.map(x => x.gap + ' ' + nm(x)).join(', ')}.` };
  if (wash.length) return { warn: true, line: `${plural0(jobs.length, 'job', 'jobs')} in the next 7 days. Wash ${wash.map(x => plural0(x.loads, 'load', 'loads') + ' of ' + nm(x)).join(', ')} to cover them.` };
  return { warn: false, line: `${plural0(jobs.length, 'job', 'jobs')} in the next 7 days, and your clean towels cover them.` + (ps.length > 1 ? '' : '') };
}
function renderTowels() {
  const tw = towels();
  if (!tw) return `<div class="empty">Keep count of clean and used towels, one pile per color, and see before a detail if you'll run short.<br><br><button type="button" data-act="towelSetup">Set up 4 colors: glass, interior, paint, wheels</button><br><br><button type="button" class="ghost" data-act="towelSetupOne">Or start with one pile</button><p class="muted small" style="margin:10px 0 0">You can rename them, change their colors and add more.</p></div>`;
  const jobs = weekJobs(), plan = T.towelPlan(tw.piles, jobs, tw.perLoad), hl = towelHeadline(plan, jobs);
  const rows = tw.piles.map((p, i) => {
    const x = plan[i], sw = swatchOf(p.swatch);
    const st = !jobs.length ? `${p.clean} clean, ${p.used} used` : x.gap ? `Short ${x.gap} even after washing` : x.loads ? `Wash ${plural0(x.loads, 'load', 'loads')} to cover the week` : `${x.spare} to spare after the week's ${x.need}`;
    const b = x.firstShort >= 0 ? jobs[x.firstShort] : null;
    return `<div class="suprow towelrow${x.gap ? ' low' : ''}"><button type="button" class="supname" data-act="towelEdit" data-tid="${esc(p.id)}"><b><i class="swatch" style="background:${sw[2]}"></i>${esc(p.name)} <span class="muted small">${esc(sw[1])}</span></b>` +
      `<span class="muted small">${p.clean} clean · ${p.used} used${jobs.length ? ' · week needs ' + x.need : ''}</span><span class="small${x.gap || x.loads ? ' flag' : ''}">${esc(st)}${b && (x.gap || x.loads) ? ' · runs out by ' + esc(dayLabel(b.date)) + (b.time ? ' ' + esc(time12(b.time)) : '') : ''}</span>` +
      `<span class="supbar"><i style="width:${(p.clean + p.used ? p.clean / (p.clean + p.used) * 100 : 0).toFixed(0)}%;background:${sw[2]}"></i></span></button>` +
      (x.nextWash ? `<button type="button" class="ghost sm" data-act="towelWash" data-tid="${esc(p.id)}">Washed ${x.nextWash}</button>` : '') + `</div>`;
  }).join('');
  return `<div class="card"><h3 style="margin:0">Next 7 days</h3><p class="${hl.warn ? 'warnline' : 'muted'}" style="margin:6px 0 0">${esc(hl.line)}</p></div>` + rows +
    `<div class="field" style="margin-top:12px"><span>Towels in one wash load</span><input id="towelLoad" type="number" inputmode="numeric" min="1" max="200" step="1" value="${tw.perLoad}"></div>` +
    `<p class="muted small">Logging a job moves its towels from clean to used. Deleting the job puts them back.</p>` +
    `<div class="docacts"><button type="button" class="ghost" data-act="towelAdd">Add a color</button></div>`;
}
let editingPile = null, pileSwatch = 'gray';
function openTowelEdit(p) {
  editingPile = p || null; pileSwatch = p ? p.swatch : 'gray';
  const f = $('#towelForm').elements; $('#towelForm').reset();
  f.name.value = p ? p.name : ''; f.clean.value = p ? p.clean : ''; f.used.value = p ? p.used : ''; f.fallback.value = p ? p.fallback : 3; f.low.value = p && HS && HS.pileMark(p) !== null ? HS.pileMark(p) : '';
  $('#towelTitle').textContent = p ? 'Edit ' + p.name : 'Add a color';
  $('#delTowel').hidden = !p;
  $('#towelPer').innerHTML = S.settings.services.filter(s => s.name).map(s => `<label class="field"><span>${esc(s.name)}</span><input type="number" inputmode="numeric" min="0" max="99" step="1" data-tper="${esc(s.id)}" placeholder="Same as above" value="${p && p.per[s.id] != null ? p.per[s.id] : ''}"></label>`).join('');
  towelSwatches(); openSheet('#towelSheet');
}
function towelSwatches() {
  $('#towelSwatch').innerHTML = SWATCH.map(([k, n, c]) => `<button type="button" class="chip${pileSwatch === k ? ' on' : ''}" data-act="towelSw" data-tsw="${k}"><i class="swatch" style="background:${c}"></i>${esc(n)}</button>`).join('');
}
function saveTowel(e) {
  e.preventDefault();
  const f = $('#towelForm').elements, name = f.name.value.trim();
  if (!name) { f.name.focus(); return; }
  if (!towels()) S.towels = { piles: [], perLoad: 8, counted: {}, updatedAt: now() };
  const per = {};
  document.querySelectorAll('#towelPer [data-tper]').forEach(i => { if (i.value !== '') per[i.dataset.tper] = T.whole(i.value, 99); });
  const p = editingPile ? pileById(editingPile.id) : { id: uid() + Math.random().toString(36).slice(2, 5) };
  Object.assign(p, { name: name.slice(0, 40), swatch: pileSwatch, clean: T.whole(f.clean.value), used: T.whole(f.used.value), fallback: T.whole(f.fallback.value, 99), per, updatedAt: now() });
  if (f.low.value.trim() === '') delete p.low; else p.low = T.whole(f.low.value);
  if (!editingPile) S.towels.piles.push(p);
  S.towels.updatedAt = now(); persist(); closeSheet(); renderStock();
  toast(editingPile ? name + ' saved.' : name + ' added.');
}
function deleteTowel() {
  const p = editingPile && pileById(editingPile.id); if (!p) return;
  const before = JSON.stringify(S.towels);
  S.towels.piles = S.towels.piles.filter(x => x.id !== p.id); S.towels.updatedAt = now();
  persist(); closeSheet(); renderStock();
  toast(p.name + ' deleted', 'Undo', () => { S.towels = JSON.parse(before); persist(); renderStock(); });
}
function towelWash(id) {
  const p = pileById(id); if (!p) return;
  const n = Math.min(S.towels.perLoad, p.used); if (!n) return;
  p.used -= n; p.clean += n; p.updatedAt = S.towels.updatedAt = now(); persist(); renderStock();
  toast(plural0(n, p.name + ' towel', p.name + ' towels') + ' back to clean.', 'Undo', () => { const q = pileById(id); if (q) { q.clean -= Math.min(n, q.clean); q.used += n; persist(); renderStock(); } });
}
/* a new job takes its towels once; deleting it gives back exactly what it took */
function towelsUse(j) {
  const tw = towels(); if (!tw || tw.counted[j.id]) return '';
  const { took, short } = T.takeForJob(tw.piles, j.serviceId);
  Object.entries(took).forEach(([id, n]) => { const p = pileById(id); p.clean -= n; p.used += n; p.updatedAt = now(); });
  tw.counted[j.id] = took; tw.updatedAt = now();
  const s = Object.entries(short).map(([id, n]) => n + ' ' + pileById(id).name);
  return s.length ? '. Not enough clean towels: ' + s.join(', ') + ' short' : '';
}
function towelsGiveBack(j) {
  const tw = towels(); if (!tw || !tw.counted[j.id]) return;
  Object.entries(tw.counted[j.id]).forEach(([id, n]) => { const p = pileById(id); if (!p) return; const m = Math.min(n, p.used); p.used -= m; p.clean += m; p.updatedAt = now(); });
  delete tw.counted[j.id]; tw.updatedAt = now();
}
function towelHomeLine() {
  const tw = towels(); if (!tw) return null;
  const jobs = weekJobs(); if (!jobs.length) return null;
  const hl = towelHeadline(T.towelPlan(tw.piles, jobs, tw.perLoad), jobs);
  return hl.warn ? hl.line.replace(/^.*?days\. /, 'Towels: ') : null;
}

/* ---------- 1.18 Running low and the supplies file for Basket ----------
   A supply is low at or under its "Warn me at" mark (ounces or pieces); a towel color at or under its own
   "Running low at" mark of clean towels. Towels that only need a wash stay off the Basket file. The file is
   contract B (homebase.supplies) of Flapjack round 2: supply names and how many to buy, nothing about clients. */
function lowNow() {
  if (!HS) return S.supplies.filter(isLow).map(s => ({ from: 'supply', id: s.id, name: s.name, level: s.have > 0 ? 'low' : 'out', buy: true, wash: false, have: s.have }));
  const tw = towels();
  const picks = {}; Object.entries(PICKS).forEach(([k, p]) => { if (p && p[0] && p[0] !== 'No proven pick yet') picks[k] = p[0]; });
  return HS.lowList({ supplies: S.supplies, piles: tw ? tw.piles : [], weekUse: S.supplies.length ? weekAhead().total : {}, picks,
    swatchName: Object.fromEntries(SWATCH.map(([k, n]) => [k, n])) });
}
function lowRow(x) {
  if (x.from === 'supply') { const s = supById(x.id); return s ? getRow(s) : ''; }
  const p = pileById(x.id); if (!p) return '';
  const sw = SWATCH.find(w => w[0] === p.swatch) || SWATCH[SWATCH.length - 1];
  const why = `${plural0(p.clean, 'clean', 'clean')}, ${p.used} in the wash · ` + (x.buy ? 'buy ' + x.need : 'a wash covers it');
  return `<div class="suprow low"><button type="button" class="supname" data-act="towelEdit" data-tid="${esc(p.id)}"><b><i class="swatch" style="background:${sw[2]}"></i>${esc(x.name)}</b><span class="muted small">${esc(why)}</span></button>` +
    (p.used ? `<button type="button" class="ghost sm" data-act="towelWash" data-tid="${esc(p.id)}">Washed ${Math.min(S.towels.perLoad, p.used)}</button>` : '') + `</div>`;
}
function lowBlock(list) {
  if (!list.length) return '';
  const buy = list.filter(x => x.buy).length;
  return '<h4 class="suph">Running low</h4>' + list.map(lowRow).join('') +
    (HS ? `<div class="docacts lowacts">${buy ? `<button type="button" data-act="lowBasket">Save for Basket (${buy})</button><button type="button" class="ghost" data-act="lowCopy">Copy for Basket</button>` : ''}</div>` +
      `<p class="muted small">${buy ? 'Basket adds these to its Detailing section and never doubles a row. Only supply names and how many to buy go in the file.' : 'Nothing here needs buying. A wash covers the towels.'}</p>` : '');
}
/* the file's text, or null after telling the person why not */
function suppliesText() {
  if (!HS || !window.FlapjackHandoffLite) { toast('The Basket file needs the latest app files. Close Home Base and open it again.'); return null; }
  try { return HS.buildFile(lowNow(), { lite: window.FlapjackHandoffLite, version: VERSION, asOf: today() }); }
  catch (e) { toast(e && /^supplies-/.test(e.code || '') ? e.message : 'Home Base couldn\'t make the Basket file. Your data wasn\'t changed.'); return null; }
}
async function lowBasket(copy) {
  const out = suppliesText(); if (!out) return;
  const names = out.items.map(x => x.name), list = names.slice(0, 4).join(', ') + (names.length > 4 ? ' and ' + (names.length - 4) + ' more' : '');
  if (copy) {
    try { await navigator.clipboard.writeText(out.text); toast(`Copied ${plural(names.length, 'supply', 'supplies')} for Basket: ${list}. Paste it in Basket's import.`); }
    catch (e) { toast('Copying didn\'t work on this phone. Use Save for Basket instead.'); }
    return;
  }
  if (!await confirmBox(`${plural(names.length, 'supply', 'supplies')} to buy: ${list}. Only supply names and how many to buy go in the file. Clients, cars, prices and notes stay in Home Base.`, 'Save Basket file')) return;
  const ok = await giveFile('homebase-supplies-' + today() + '.json', out.text, 'application/json');
  if (ok) toast('Basket file ready. Open it in Basket to add these to Detailing.');
}
/* Job done: what came off the shelf for this job, and anything now at or under its mark */
function shelfFor(j) {
  const tw = towels(), took = tw && tw.counted[j.id] ? Object.entries(tw.counted[j.id]).map(([id, n]) => [pileById(id), n]).filter(([p, n]) => p && n > 0) : [];
  const ch = checkForJob(j), used = ch ? Object.entries(ch.used || {}).map(([id, n]) => [supById(id), n]).filter(([s, n]) => s && n > 0) : [];
  return { took, used, ch };
}
function renderWrapShelf() {
  const el = $('#wrapShelf'); if (!el) return;
  const j = wrapJob && S.jobs.find(x => x.id === wrapJob.id); if (!j) { el.innerHTML = ''; return; }
  const { took, used, ch } = shelfFor(j);
  if (!took.length && !used.length && !towels() && !S.supplies.length) { el.innerHTML = ''; return; }
  const low = lowNow(), rows = [...took.map(([p, n]) => [p.name + ' towels', plural0(n, 'towel', 'towels')]), ...used.map(([s, n]) => [s.name, amt(s, n)])];
  el.innerHTML = `<h3 class="sp">Off your shelf</h3>` +
    (rows.length ? `<ul class="uselist">${rows.map(([a, b]) => `<li><span>${esc(a)}</span><b>${esc(b)}</b></li>`).join('')}</ul>` : '') +
    `<p class="muted small" style="margin:6px 2px 0">${rows.length ? 'Counted once for this job. Editing it later takes nothing more.' : ch ? 'Its checklist hasn\'t counted any product yet. Product comes off as parts turn green.' : 'Mark parts green on the car checklist and their product comes off your stock.'}</p>` +
    (low.length ? `<p class="warnline" style="margin:8px 2px 0">Running low: ${esc(low.slice(0, 3).map(x => x.name).join(', '))}${low.length > 3 ? ' and ' + (low.length - 3) + ' more' : ''}.</p><div class="btnrow tight">${HS && low.some(x => x.buy) ? '<button type="button" class="sm" data-act="lowBasket">Save for Basket</button>' : ''}<button type="button" class="ghost sm" data-act="openShopping">See Running low</button></div>` : '');
}

/* Pickup check: while the job timer runs, is the agreed pickup still on? */
const PICK_STEPS = [['rest', 'Rest of the detail'], ['vac', 'Final vacuum'], ['glass', 'Interior glass'], ['look', 'Final inspection'], ['pack', 'Pack up']];
const PICK_MINS = { vac: 15, glass: 10, look: 8, pack: 7 };
const nowMins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
function serviceAvg(serviceId) {
  const t = today(), js = S.jobs.filter(j => j.serviceId === serviceId && j.date <= t && jobMins(j) > 0 && jobMins(j) <= 960);
  return js.length ? Math.round(js.reduce((n, j) => n + jobMins(j), 0) / js.length) : 0;
}
function pickupState() {
  const t = tmr(); if (!t) return null;
  if (!t.pickup) {
    const b = t.bookingId && bookingById(t.bookingId), avg = (b && serviceAvg(b.serviceId)) || 120;
    const started = new Date(t.startedAt), startMin = started.getHours() * 60 + started.getMinutes();
    const from = b && T.toMin(b.time) !== null && b.date === today() ? T.toMin(b.time) : startMin;
    const ready = Math.ceil((from + avg + 5) / 5) * 5, gone = Math.round(timerMs(t) / 60000);
    t.pickup = { readyBy: T.clockOf(ready), tomorrow: ready >= 1440, handoff: 5, touched: now(),
      steps: PICK_STEPS.map(([k, label]) => ({ k, label, mins: k === 'rest' ? Math.max(0, avg - gone - 40) : PICK_MINS[k], done: false })) };
    persist();
  }
  return t.pickup;
}
function openPickup() { if (!pickupState()) { toast('Start the job timer first.'); return; } renderPickup(); openSheet('#pickupSheet'); clearInterval(openPickup._i); openPickup._i = setInterval(() => { if (openEl && openEl.id === 'pickupSheet') renderPickup(true); else clearInterval(openPickup._i); }, 30000); }
function pickupText(p, t) {
  const b = t.bookingId && bookingById(t.bookingId), c = b && b.clientId ? clientById(b.clientId) : null;
  const who = firstName((c && c.name) || (b && b.client) || t.client || '');
  return { body: `Hi ${who}, I expect to have your vehicle ready by ${time12(T.clockOf(p.ready))}. Does that still work for pickup?`, phone: (b && b.phone) || (c && c.phone) || '' };
}
function renderPickup(tick) {
  const t = tmr(), pk = t && t.pickup; if (!pk) { closeSheet(); return; }
  const p = T.pickupPlan({ nowMin: nowMins(), readyBy: pk.readyBy, tomorrow: pk.tomorrow, steps: pk.steps, handoff: pk.handoff });
  const stale = !!t.pausedAt || Date.now() - Date.parse(pk.touched || 0) > 30 * 60000;
  let top = `<p class="muted">Set the agreed pickup time below.</p>`, draft = '';
  if (p) {
    const later = p.ready >= 1440 ? ' tomorrow' : '';
    top = `<div class="wrapsum"><small>${p.slack < 0 ? 'Pickup slips' : 'On track'}</small><strong>${p.slack < 0 ? 'Late by ' + hrsText(-p.slack) : 'Ready by ' + time12(T.clockOf(p.ready)) + later}</strong><span>${p.slack < 0 ? 'Allow until ' + time12(T.clockOf(p.ready)) + later + ' for the rest of the work.' : hrsText(p.slack) + ' to spare, counting ' + pk.handoff + ' min to hand back the keys.'}</span></div>`;
    if (stale) draft = `<div class="autofill"><p class="small" style="margin:0 0 8px"><b>Check the minutes left first.</b> ${t.pausedAt ? 'The timer is paused.' : 'They haven\'t changed in over 30 minutes.'} The message waits until they're right.</p><button type="button" class="sm" data-act="pickupOk">They're right</button></div>`;
    else if (p.slack < 0) { const m = pickupText(p, t); draft = `<h3 class="sp">Message for the client</h3><p class="draftmsg">${esc(m.body)}</p><div class="mini"><button type="button" class="sm" data-act="pickupCopy">Copy</button>${m.phone ? `<a class="sm" href="${esc(smsTo(m.phone, m.body))}">Text them</a>` : ''}</div><p class="muted small">Nothing sends by itself.</p>`; }
  }
  const open = pk.steps.findIndex(s => !s.done), last = pk.steps.map(s => s.done).lastIndexOf(true);
  $('#pickupTop').innerHTML = top + draft;
  if (tick) return;
  $('#pickupSteps').innerHTML = pk.steps.map((s, i) => `<div class="suprow${s.done ? ' have' : ''}"><label class="field" style="flex:1;margin:0"><span>${esc(s.label)}${s.done ? ' · done' : ''}</span><input type="number" inputmode="numeric" min="0" max="600" step="1" data-pstep="${i}" value="${s.mins}"${s.done ? ' disabled' : ''}></label></div>`).join('') +
    `<div class="mini">${open >= 0 ? `<button type="button" class="sm" data-act="pickupDone">Finish ${esc(pk.steps[open].label.toLowerCase())}</button><button type="button" class="ghost sm" data-act="pickupDelay">Add 15 min</button>` : ''}${last >= 0 ? `<button type="button" class="ghost sm" data-act="pickupBack">Reopen ${esc(pk.steps[last].label.toLowerCase())}</button>` : ''}</div>`;
  const f = $('#pickupForm').elements; f.readyBy.value = pk.readyBy; f.tomorrow.checked = !!pk.tomorrow; f.handoff.value = pk.handoff;
}
function pickupTouch() { const pk = pickupState(); if (pk) { pk.touched = now(); persist(); } }
function pickupAct(act) {
  const pk = pickupState(); if (!pk) return;
  const open = pk.steps.findIndex(s => !s.done), last = pk.steps.map(s => s.done).lastIndexOf(true);
  if (act === 'pickupDone' && open >= 0) pk.steps[open].done = true;
  else if (act === 'pickupDelay' && open >= 0) pk.steps[open].mins = Math.min(600, pk.steps[open].mins + 15);
  else if (act === 'pickupBack' && last >= 0) pk.steps[last].done = false;
  pickupTouch(); renderPickup();
}
async function pickupCopy() {
  const t = tmr(), pk = t && t.pickup; if (!pk) return;
  const p = T.pickupPlan({ nowMin: nowMins(), readyBy: pk.readyBy, tomorrow: pk.tomorrow, steps: pk.steps, handoff: pk.handoff }); if (!p) return;
  toast(await copyText(pickupText(p, t).body) ? 'Message copied.' : 'Press and hold the message to copy it.');
}

/* Worth owning? Compare buying a tool with renting or borrowing it, for the jobs you expect. */
let worthKey = null;
const worthOf = k => ((S.settings.worth ||= {})[k] ||= { buy: '', extras: '', upkeep: '', rent: '', tripMiles: '', tripOther: '', borrow: '', useBorrow: false, jobs: '' });
function worthHistory(key) {
  const d = new Date(); d.setDate(d.getDate() - 90); const from = ymd(d), t = today();
  const uses = pkg => missingFor(HBCar.PKG[pkg].parts, 'heavy').includes(key) || HBCar.PKG[pkg].parts.some(p => { const st = stepOf(p, 'heavy'); return st && st.uses.includes(key); });
  const recent = S.jobs.filter(j => j.date >= from && j.date <= t);
  const any = ['full', 'refresh', 'maint'].some(uses);
  return { n: any ? recent.filter(j => uses(guessPkg(jobService(j)))).length : recent.length, matched: any };
}
function openWorth(key) {
  worthKey = key; const v = worthOf(key), u = catOf(key), h = worthHistory(key);
  if (v.jobs === '') v.jobs = h.n || 4;
  const f = $('#worthForm').elements;
  ['buy', 'extras', 'upkeep', 'rent', 'tripMiles', 'tripOther', 'borrow', 'jobs'].forEach(k => { f[k].value = v[k]; });
  f.useBorrow.checked = !!v.useBorrow;
  f.tripRate.value = S.settings.rentalRate || ''; f.tripRate.placeholder = 'e.g. ' + mileRate(yearOf(today())).rate.toFixed(2);
  $('#worthTitle').textContent = (u ? u.name : 'This tool');
  renderWorth(); openSheet('#worthSheet');
}
function renderWorth() {
  const v = worthOf(worthKey), f = $('#worthForm').elements, h = worthHistory(worthKey);
  const c = T.ownCosts({ ...v, tripRate: S.settings.rentalRate || 0 });
  const m = n => money(n / 100);
  const line = c.cross ? plural0(c.cross, 'job', 'jobs') + ' to match or beat renting' : c.fixed === 0 && c.rent === c.own ? 'Same cost either way' : 'Renting stays cheaper';
  const diff = c.ownTotal - c.rentTotal;
  $('#worthOut').innerHTML = `<div class="wrapsum"><small>${esc((catOf(worthKey) || {}).name || 'Tool')}</small><strong>${esc(line)}</strong><span>${m(c.fixed)} up front, then ${m(c.own)} a job to own. Renting is ${m(c.rent)} a job${c.drive ? ', with ' + m(c.drive) + ' of driving at your rental rate' : ''}.</span></div>` +
    `<div class="kv"><div><small>Own, ${plural0(c.jobs, 'job', 'jobs')}</small><b>${m(c.ownTotal)}</b></div><div><small>Rent</small><b>${m(c.rentTotal)}</b></div>${v.useBorrow ? `<div><small>Borrow</small><b>${m(c.borrowTotal)}</b></div>` : ''}</div>` +
    `<p class="muted small">${diff === 0 ? 'At ' + plural0(c.jobs, 'job', 'jobs') + ', owning and renting cost the same.' : 'At ' + plural0(c.jobs, 'job', 'jobs') + ', ' + (diff < 0 ? 'owning' : 'renting') + ' costs ' + m(Math.abs(diff)) + ' less.'}</p>` +
    `<div class="mini"><button type="button" class="ghost sm" data-act="worthJobs" data-n="2">Try 2 jobs</button>${c.cross && c.cross <= 9999 ? `<button type="button" class="sm" data-act="worthJobs" data-n="${c.cross}">Try ${plural0(c.cross, 'job', 'jobs')}</button>` : ''}<button type="button" class="ghost sm" data-act="worthJobs" data-n="${h.n || 1}">My last 90 days: ${h.n}</button></div>` +
    `<p class="muted small">${h.matched ? 'The last 90 days counts the jobs whose checklist uses this.' : 'The checklist doesn\'t use this, so the last 90 days counts every job.'}</p>`;
  $('#worthBorrowField').hidden = !v.useBorrow;
  if (document.activeElement !== f.jobs) f.jobs.value = v.jobs;
}
function onWorthInput(e) {
  const k = e.target.name; if (!worthKey || !k) return;
  const v = worthOf(worthKey);
  if (k === 'tripRate') { const r = Number(e.target.value); if (e.target.value === '') delete S.settings.rentalRate; else if (Number.isFinite(r) && r >= 0 && r < 20) S.settings.rentalRate = Math.round(r * 1000) / 1000; }
  else if (k === 'useBorrow') v.useBorrow = e.target.checked;
  else if (k === 'jobs') v.jobs = T.whole(e.target.value) || '';
  else if (k in v) v[k] = e.target.value === '' ? '' : Math.max(0, Number(e.target.value) || 0);
  persist(); renderWorth();
}
function cleanWorth(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const keys = ['buy', 'extras', 'upkeep', 'rent', 'tripMiles', 'tripOther', 'borrow', 'jobs'];
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => catOf(k) && v && typeof v === 'object' && !Array.isArray(v))
    .map(([k, v]) => [k, { ...Object.fromEntries(keys.map(f => [f, v[f] === '' || v[f] == null || !Number.isFinite(Number(v[f])) ? '' : Math.max(0, Number(v[f]))])), useBorrow: !!v.useBorrow }]));
}

/* ---------- backup ---------- */
function stamp() { const d = new Date(); return ymd(d) + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); }
async function giveFile(name, text, type) {
  const blob = new Blob([text], { type });
  try {
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true;
  } catch (e) { toast('This screen can\'t save files. Open the installed app to save a backup.'); return false; }
}
async function exportJson(withPhotos = true) {
  const photos = withPhotos ? await photosForBackup() : [];
  const ok = await giveFile('home-base-backup-' + stamp() + '.json', JSON.stringify({ app: 'spring-cleaning-home-base', exportedAt: now(), ...S, photos }, null, 1), 'application/json');
  if (ok) { if (withPhotos) S.settings.lastBackup = now(); persist(); render(); toast(withPhotos ? 'Backup file ready' + (photos.length ? ', with ' + plural(photos.length, 'photo', 'photos') : '') + '. Keep it in Files or iCloud Drive.' : 'Backup file ready, without photos. Keep a full backup too.'); }
}
/* Schedule only (draft). A small Flapjack Handoff file for Morning Prep with no client details. See schedule.js.
   It does not count as a backup, so it leaves the backup reminder alone. */
async function exportSchedule() {
  if (!window.HBSchedule) { toast('Schedule only needs the latest app files. Close Home Base and open it again.'); return; }
  let out;
  try { out = HBSchedule.build(S, { today: today(), version: VERSION }); }
  catch (e) { toast(e && e.code === 'schedule-refused' ? e.message : 'Home Base couldn\'t make the schedule file. Your data wasn\'t changed.'); return; }
  const c = out.counts;
  const what = c.bookings ? plural(c.bookings, 'upcoming booking', 'upcoming bookings') + (c.noTime ? ' (' + c.noTime + ' with no start time yet)' : '') : 'No upcoming bookings';
  if (!await confirmBox(what + ' and ' + plural(c.services, 'service average', 'service averages') + '. Only dates, times and service names go in the file. Names, phone numbers, addresses, cars, prices and notes stay in Home Base.' + (c.skipped ? ' ' + plural(c.skipped, 'booking was', 'bookings were') + ' left out because the date needs checking.' : ''), 'Save schedule file')) return;
  const ok = await giveFile('homebase-schedule-' + stamp() + '.json', out.text, 'application/json');
  if (ok) toast('Schedule file ready. It isn\'t a backup, so keep saving those too.');
}
function exportCsv() {
  const head = ['Date', 'Client', 'Vehicle', 'Size', 'Service', 'Add-ons', 'Amount', 'Tip', 'Total', 'Paid by', 'To savings', 'Minutes', 'Miles', 'Notes'];
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = sortedJobs().reverse().map(j => [j.date, j.client, j.vehicle, sizeName(j.size), jobService(j), (j.addons || []).map(a => a.name).join('; '), j.amount, j.tip, total(j), j.method, j.saved, jobMins(j) || '', j.miles || '', j.notes]);
  giveFile('home-base-jobs-' + stamp() + '.csv', [head, ...rows].map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
function exportClientsCsv() {
  const head = ['Name', 'Phone', 'Email', 'Area', 'Plan', 'Cars', 'Jobs', 'Spent', 'Last visit', 'Notes'];
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [...S.clients].sort((a, b) => a.name.localeCompare(b.name)).map(c => { const st = clientStats(c); return [c.name, c.phone, c.email, c.area, c.plan === '14' ? 'Every 2 weeks' : c.plan === '30' ? 'Monthly' : '', c.vehicles.map(v => v.desc).join('; '), st.js.length, st.spent, st.last || '', c.notes]; });
  giveFile('home-base-clients-' + stamp() + '.csv', [head, ...rows].map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
function exportExpCsv() {
  const head = ['Date', 'Type', 'What for', 'Amount'];
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [...S.expenses].sort((a, b) => a.date.localeCompare(b.date)).map(x => [x.date, x.category, x.note, x.amount]);
  giveFile('home-base-expenses-' + stamp() + '.csv', [head, ...rows].map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
function mergeList(cur, inc) {
  const m = new Map(cur.map(x => [x.id, x]));
  let added = 0;
  (inc || []).forEach(x => {
    if (!x || !x.id) return;
    const have = m.get(x.id);
    if (!have) { m.set(x.id, x); added++; } else if ((x.updatedAt || '') > (have.updatedAt || '')) m.set(x.id, x);
  });
  return [[...m.values()], added];
}
async function importFile(file) {
  let data;
  const read = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(f); });
  try { data = JSON.parse(await read(file)); } catch (e) { toast('That file isn\'t a Home Base backup.'); return; }
  if (!data || !Array.isArray(data.jobs) || !data.settings) { toast('That file isn\'t a Home Base backup.'); return; }
  const clean = x => x && typeof x.id === 'string' && typeof x.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date);
  const empty = !S.jobs.length && !S.savings.length && !S.clients.length && !(S.docs || []).length && !(S.bookings || []).length && !(S.expenses || []).length;
  const cleanClient = x => x && typeof x.id === 'string' && typeof x.name === 'string';
  const [clients, ac] = mergeList(S.clients, (data.clients || []).filter(cleanClient));
  S.clients = clients.map(c => ({ ...c, vehicles: Array.isArray(c.vehicles) ? c.vehicles : [] }));
  const [jobs, aj] = mergeList(S.jobs, data.jobs.filter(clean));
  const [savings, as] = mergeList(S.savings, (data.savings || []).filter(clean));
  const cleanDoc = x => clean(x) && (x.kind === 'invoice' || x.kind === 'quote') && Array.isArray(x.lines);
  const [docs, ad] = mergeList(S.docs || [], (data.docs || []).filter(cleanDoc));
  const cleanBooking = x => clean(x) && typeof x.status === 'string';
  const [bookings, ab] = mergeList(S.bookings || [], (data.bookings || []).filter(cleanBooking));
  const [expenses, ax] = mergeList(S.expenses || [], (data.expenses || []).filter(x => clean(x) && typeof x.amount === 'number'));
  const cleanCheck = x => x && typeof x.id === 'string' && x.parts && typeof x.parts === 'object' && !Array.isArray(x.parts);
  const [checks, ak] = mergeList(S.checks || [], (data.checks || []).filter(cleanCheck).map(x => ({ ...x, pkg: HBCar.PKG[x.pkg] ? x.pkg : 'full',
    parts: Object.fromEntries(Object.entries(x.parts).filter(([k, v]) => HBCar.LABEL[k] && (v === 'gold' || v === 'green'))),
    dirt: Object.fromEntries(Object.entries(x.dirt && typeof x.dirt === 'object' && !Array.isArray(x.dirt) ? x.dirt : {}).filter(([k, v]) => HBCar.LABEL[k] && DIRT_KEYS.includes(v))),
    counted: x.counted && typeof x.counted === 'object' && !Array.isArray(x.counted) ? Object.fromEntries(Object.entries(x.counted).filter(([k, v]) => HBCar.LABEL[k] && DIRT_KEYS.includes(v))) : undefined })));
  const [supplies] = mergeList(S.supplies || [], (data.supplies || []).map(cleanSupply).filter(Boolean));
  const [drives] = mergeList(S.drives || [], (data.drives || []).filter(x => clean(x) && typeof x.miles === 'number' && x.miles > 0));
  const [taxSet] = mergeList(S.taxSet || [], (data.taxSet || []).filter(x => clean(x) && typeof x.amount === 'number'));
  checks.forEach(c => { c.used = Object.fromEntries(Object.entries(c.used && typeof c.used === 'object' && !Array.isArray(c.used) ? c.used : {}).filter(([k, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0)); });
  S.jobs = jobs; S.savings = savings; S.docs = docs; S.bookings = bookings; S.expenses = expenses; S.checks = checks; S.supplies = supplies; S.drives = drives; S.taxSet = taxSet; migrate(S); fixNumbers();
  if (empty) { const st = data.settings; S.settings = { ...S.settings, goal: Number(st.goal) || S.settings.goal, weekStart: st.weekStart === 0 ? 0 : 1, remindDays: Number.isFinite(Number(st.remindDays)) && st.remindDays !== null ? Number(st.remindDays) : S.settings.remindDays, services: Array.isArray(st.services) && st.services.length ? st.services : S.settings.services, addons: Array.isArray(st.addons) ? st.addons : S.settings.addons, biz: { ...BIZ_DEFAULT, ...(st.biz || {}) } }; fixNumbers(); }
  if (empty && data.settings) { const p = Number(data.settings.taxPct); if (Number.isFinite(p) && p >= 0 && p <= 60) S.settings.taxPct = p; const mr = data.settings.mileRates; if (mr && typeof mr === 'object' && !Array.isArray(mr)) S.settings.mileRates = Object.fromEntries(Object.entries(mr).filter(([k, v]) => /^\d{4}$/.test(k) && typeof v === 'number' && v > 0 && v < 5)); }
  if (empty && data.settings && Array.isArray(data.settings.shortcuts)) S.settings.shortcuts = cleanShortcuts(data.settings.shortcuts);
  /* 1.17: towel piles come back on an empty or towel-free phone; otherwise today's counts stay and only the jobs already counted are joined */
  const inTw = cleanTowels(data.towels);
  if (inTw && !towels()) S.towels = inTw; else if (inTw) S.towels.counted = { ...inTw.counted, ...S.towels.counted };
  if (data.settings) { const w = cleanWorth(data.settings.worth); if (Object.keys(w).length) S.settings.worth = { ...w, ...(S.settings.worth || {}) }; const r = Number(data.settings.rentalRate); if (S.settings.rentalRate == null && Number.isFinite(r) && r >= 0 && r < 20) S.settings.rentalRate = r; }
  const ap = await restorePhotos(data.photos);
  persist(); render(); toast(`${ap ? 'Restored ' + plural(ap, 'photo', 'photos') + '. ' : ''}Restored ${aj} ${aj === 1 ? 'job' : 'jobs'}, ${ab} ${ab === 1 ? 'booking' : 'bookings'}, ${ac} ${ac === 1 ? 'client' : 'clients'}, ${ad} ${ad === 1 ? 'invoice or quote' : 'invoices and quotes'}, ${ax} ${ax === 1 ? 'expense' : 'expenses'}${ak ? ', ' : ' and '}${as} savings ${as === 1 ? 'entry' : 'entries'}${ak ? ` and ${ak} car ${ak === 1 ? 'checklist' : 'checklists'}` : ''}.`);
}

/* ---------- price list editing ---------- */
function onPriceInput(e) {
  const row = e.target.closest('[data-svc],[data-addon]'); if (!row) return;
  const f = e.target.dataset.f, v = e.target.value;
  if (row.dataset.svc) {
    const s = S.settings.services.find(x => x.id === row.dataset.svc); if (!s) return;
    if (f === 'name') s.name = v; else s.prices[f] = v === '' ? null : num(v);
  } else {
    const a = S.settings.addons.find(x => x.id === row.dataset.addon); if (!a) return;
    if (f === 'name') a.name = v; else a.price = num(v);
  }
  persist();
}

/* ---------- stock: supplies, shopping list, upgrades and product use ---------- */
/* A supply is { id, key, name, kind: 'chem' | 'tool' | 'towel', unit: 'oz' | 'count', have, size, low, own, on: [surface], per, createdAt, updatedAt }.
   key links it to the catalog below, and then the checklist steps decide where it gets used. A supply with no key uses the surfaces in on.
   own false means it's on the shopping list. per is how much one area takes at medium dirt; light is half, heavy is double. */
const KINDS = { chem: 'Chemicals', tool: 'Tools and gear', towel: 'Towels and pads' };
const SURF = { plastic: 'Plastic and trim', fabric: 'Seats, carpet and cloth', glass: 'Glass', wheels: 'Wheels and tires', paint: 'Paint', finish: 'Last look' };
const SURF_OF = {};
[['plastic', ['dash', 'console', 'door_panels', 'jambs']], ['fabric', ['seats_f', 'seats_r', 'carpet', 'mats', 'headliner', 'cargo']],
 ['glass', ['glass_in', 'windshield', 'd_glass', 'p_glass', 'rear_glass']], ['wheels', ['wheel_df', 'wheel_pf', 'wheel_pr', 'wheel_dr']], ['finish', ['final']]]
  .forEach(([s, ps]) => ps.forEach(p => { SURF_OF[p] = s; }));
HBCar.PARTS.forEach(p => { if (!SURF_OF[p.id] && p.area === 'outside') SURF_OF[p.id] = 'paint'; });
const DIRT_X = { light: 0.5, med: 1, heavy: 2 };
const PKG_TIME = { full: 'Up to 6 hours inside, plus the outside', refresh: 'About 2 hours, vacuum and wipe', maint: 'About 2 hours inside, plus the outside wash' };
/* Everything the steps use, in the order to buy it. Amounts are starting guesses for one area at medium dirt. */
const CATALOG = [
  // [key, name, kind, unit, size, low, per, why]
  ['vac', 'Vacuum', 'tool', 'count', 0, 0, 0, ''],
  ['towels', 'Microfiber towels, color-coded by job', 'towel', 'count', 0, 0, 0, 'Separate colors for glass, interior, paint and wheels, so nothing greasy ends up on glass.'],
  ['brushes', 'Brushes and agitators (soft detail and stiff)', 'tool', 'count', 0, 0, 0, ''],
  ['sprayers', 'Spray bottles', 'tool', 'count', 0, 0, 0, ''],
  ['apc', 'Interior cleaner (all-purpose)', 'chem', 'oz', 32, 8, 1.5, 'Dash, console, doors, jambs and trim.'],
  ['fabric', 'Fabric and carpet cleaner', 'chem', 'oz', 32, 8, 2, 'Seats, carpet, mats and the headliner.'],
  ['glass', 'Glass cleaner, ammonia free', 'chem', 'oz', 32, 8, 1, 'Safe on tint.'],
  ['protect', 'Interior protectant, non-greasy with UV', 'chem', 'oz', 16, 4, 0.5, 'The finishing wipe on dash and doors. Keeps the Arizona sun off the plastic.'],
  ['stain', 'Stain and spot remover (enzyme)', 'chem', 'oz', 16, 4, 0.5, 'Food, drinks and pet messes on heavy jobs.'],
  ['soap', 'Car shampoo or rinseless wash', 'chem', 'oz', 32, 8, 0.3, 'Rinseless works with no hose at the client.'],
  ['buckets', 'Two buckets with grit guards', 'tool', 'count', 0, 0, 0, 'One soap, one rinse, so grit doesn\'t go back on the paint.'],
  ['mitt', 'Wash mitts', 'towel', 'count', 0, 0, 0, ''],
  ['dryer', 'Big plush drying towel', 'towel', 'count', 0, 0, 0, ''],
  ['wheel', 'Wheel cleaner', 'chem', 'oz', 32, 8, 2, ''],
  ['tire', 'Tire cleaner', 'chem', 'oz', 32, 8, 1, ''],
  ['wheelbrush', 'Wheel and tire brushes', 'tool', 'count', 0, 0, 0, 'Their own brushes, never used on paint.'],
  ['dressing', 'Tire dressing, water based', 'chem', 'oz', 16, 4, 0.5, 'Water based doesn\'t sling onto the paint.'],
  ['sealant', 'Spray sealant', 'chem', 'oz', 16, 4, 0.3, 'Quick protection after the wash.'],
  ['odor', 'Odor eliminator', 'chem', 'oz', 16, 4, 0.5, ''],
  ['iron', 'Iron remover', 'chem', 'oz', 16, 4, 0.5, 'Heavy wheels and paint on full details.'],
  ['clay', 'Clay mitt and lube', 'tool', 'count', 0, 0, 0, 'Rough paint and glass on full details.']
].map(([key, name, kind, unit, size, low, per, why]) => ({ key, name, kind, unit, size, low, per, why }));
/* the step-ups, best first */
const UPGRADES = [
  ['extractor', 'Hot water extractor or spot cleaner', 'Get this first. It pulls the dirt and cleaner out of seats and carpet instead of leaving them in, which is most of what makes a heavy interior look done.'],
  ['air', 'Air blower tool (compressor gun or cordless blower)', 'Clears vents, seams and seat tracks in seconds before you vacuum. A cordless blower is easier on mobile jobs than a compressor.'],
  ['drill', 'Drill brush set', 'Cheap and fast on carpet, mats and tires. Saves your arms on heavy jobs.'],
  ['shopvac', 'Stronger wet and dry vacuum', 'Worth it if your vacuum is weak. It also picks up the water when you blot or rinse mats.'],
  ['steamer', 'Steamer', 'Great on sticky cup holders, vents and odors, and it sanitizes. Nice to have, not a must: get it after the extractor.'],
  ['tank', 'Water tank and pump', 'Lets you rinse at clients with no hose. Skip it if you stick to rinseless washes.'],
  ['pressure', 'Pressure washer and foam cannon', 'Faster, safer pre-wash on muddy cars. Needs water and power at the job.'],
  ['polisher', 'Dual action polisher', 'Only if you add paint correction or wax as a paid service.']
].map(([key, name, why]) => ({ key, name, why, kind: 'tool', unit: 'count', size: 0, low: 0, per: 0 }));
/* 1.13: things that only the build levels name */
const EXTRAS = [
  ['rags', 'Rags', 'towel', 'count', 'Fine for wheels, door jambs and dirty work. Use microfiber on glass, paint and the inside.'],
  ['squeegee', 'Squeegees', 'tool', 'count', ''],
  ['glasstowel', 'Glass towels (waffle weave)', 'towel', 'count', 'Kept just for glass, so windows dry without streaks.'],
  ['detailbrush', 'Soft detail brushes (boar\'s hair)', 'tool', 'count', 'Dust out vents, seams and emblems without scratching.'],
  ['gloves', 'Nitrile gloves', 'tool', 'count', 'Keeps wheel cleaner and degreaser off your hands.'],
  ['leather', 'Leather cleaner and conditioner', 'chem', 'oz', 'For leather seats on full details.'],
  ['canopy', 'Pop-up canopy for shade', 'tool', 'count', 'Products dry too fast in the Arizona sun. Shade keeps them working and keeps you cooler.'],
  ['caddy', 'Supply caddy', 'tool', 'count', 'Carry the interior bottles and brushes to the car in one trip.'],
  ['proext', 'Pro heated extractor (whole-car tank)', 'tool', 'count', 'A heated extractor with about a 4 gallon tank gets through a whole car without refilling.'],
  ['bigair', 'Bigger compressor and air cleaning gun', 'tool', 'count', 'Blasts dirt out of seams, vents and seat tracks on heavy interiors.'],
  ['trim', 'Trim restorer', 'chem', 'oz', 'Brings faded black plastic back after the Arizona sun.'],
  ['power', 'Power: inverter first, then a generator', 'tool', 'count', 'So you never need the client\'s outlet. An inverter is quiet; a generator runs everything at once.'],
  ['padkit', 'Polishing pads, compound and polish', 'tool', 'count', 'Goes with the polisher, for paid paint correction.'],
  ['rig', 'Van or trailer, set up by job stage', 'tool', 'count', 'Everything in its own spot, heavy things low. One guide puts a full van setup at $3,000 to $8,000.']
].map(([key, name, kind, unit, why]) => ({ key, name, kind, unit, why, size: unit === 'oz' ? 16 : 0, low: unit === 'oz' ? 4 : 0, per: 0 }));
const catOf = k => CATALOG.find(c => c.key === k) || UPGRADES.find(c => c.key === k) || EXTRAS.find(c => c.key === k);
/* 1.13.1: product picks for the build list, chosen by ingredient and cost per use (research Dec 15). [product, how to mix, why it works, price and where seen] */
const PICKS = {
  apc: ['Meguiar\'s D101 All Purpose Cleaner', '10:1 for light jobs, 4:1 for dirty ones', 'Mildly alkaline with no lye, and one gallon makes about 10. Wipe it dry and keep it off screens. For leather-heavy interiors, Koch-Chemie Pol Star is pH neutral at 6:1.', '$22.99 a gallon at Autogeek'],
  fabric: ['P&S Extractor Shampoo', '2 oz per gallon', 'pH neutral and low foam, so it rinses out without leaving fabric stiff.', '$27.99 a gallon at Detailed Image'],
  glass: ['Stoner Invisible Glass', 'Ready to use', 'No ammonia, soap, scent or dye, so it\'s safe on tint and doesn\'t streak.', 'Harbor Freight carries it'],
  wheel: ['P&S Brake Buster', 'Up to 5:1', 'No acid, so it\'s safe on every factory wheel finish and on rubber.', 'About $11 a pint'],
  soap: ['Optimum No Rinse', '1 oz in 2 gallons to wash, 16:1 as a quick detailer, 64:1 as clay lube', 'Washes with no hose and no runoff into the street. Use distilled water if your tap water is hard.', 'Price not checked yet'],
  dressing: ['Meguiar\'s D170 Hyper Dressing', '1:1 for shine, 4:1 for satin', 'Water based, and works on tires, trim and inside plastic. Wipe off the extra so it doesn\'t fling.', '$59.99 a gallon or $19.99 for 32 oz'],
  towels: ['Costco Kirkland microfiber, 36-pack', '', 'Cheap and fine for interiors, wheels and glass. They can leave fine scratches on soft paint, so keep them off paint.', 'Costco'],
  dryer: ['A 70/30 edgeless drying towel', '', 'The softer blend and no stitched edge are safe on paint, where the Costco towels aren\'t.', 'Price not checked yet'],
  sealant: ['No proven pick yet', '', 'I couldn\'t find an independent test of the store spray sealants, so this one is open.', ''],
  odor: ['P&S Terminator', 'Ready to use. Let it sit 3 to 5 minutes', 'An enzyme cleaner, so it breaks down the source instead of covering the smell. Fabric and carpet only, not leather or vinyl. Skip fragrance bombs, since heat brings masked smells back.', '$11.80 a pint'],
  protect: ['303 Aerospace Protectant', 'Use it straight', 'Matte UV block. Lasts about 6 to 8 weeks inside, and one Arizona detailer got about 3 months on a dash. Keep it off glass.', ''],
  leather: ['Koch-Chemie Pol Star, then 303 Aerospace', 'Pol Star at 6:1', 'Car leather today is coated, so oil conditioners just sit on top. A pH-neutral cleaner and a water-based protectant are what it needs.', 'Pol Star price not checked yet'],
  iron: ['McKee\'s 37 or another thioglycolate iron remover', 'Ready to use', 'Thioglycolate is the ingredient that dissolves iron, the same one IronX uses. Detailers say McKee\'s is cheaper by the gallon.', ''],
  extractor: ['Bissell SpotClean Pro', 'Plain water in the tank, shampoo sprayed on separately', 'Handles seats and mats well, but it isn\'t built for all-day use. Vacuum first.', '$99.99 at Walmart, out of stock on Dec 15'],
  air: ['A cordless blower on your drill\'s battery', '', 'One battery for both tools, so you carry fewer chargers.', ''],
  steamer: ['McCulloch canister steamer', '', 'The value pick in The Drive\'s test.', 'Most car steamers cost $100 to $200'],
  proext: ['Mytee Tempo heated extractor', '', 'A heated pro extractor. Worth it once the jobs pay for it.', '$967 at Detail King']
};
const pickOf = k => k && PICKS[k];
/* the four build levels, from a starter kit to a full mobile rig. [key, note that replaces the usual why] */
const LEVELS = [
  { name: 'Starter kit', sub: 'Covers all three packages. Roughly $300 to $500, from typical prices.', items: [['vac'], ['rags'], ['drill', 'Stiff brushes for mats, carpet and tires, soft ones for seats. Keep them off paint.'], ['brushes'], ['squeegee'],
    ['towels'], ['glasstowel'], ['detailbrush'], ['sprayers', 'Chemical-resistant ones, labeled for each cleaner.'], ['apc'], ['fabric'], ['glass'], ['protect'], ['soap', 'Rinseless works with no hose at the client.'], ['buckets'], ['mitt'], ['dryer'], ['wheel'], ['tire'], ['wheelbrush'], ['dressing'], ['sealant'], ['gloves']] },
  { name: 'Level 2: first upgrades', sub: 'The biggest jump in how a car turns out.', items: [['extractor', 'A heated spot extractor pulls dirt and cleaner out of seats and carpet. Get this first.'],
    ['air', 'If your old compressor\'s tank isn\'t rusty and it runs, an air hose and blow gun make it a vent blower for small jobs. If not, get a cordless blower.'], ['stain'], ['odor'], ['leather'], ['iron'], ['clay'], ['canopy'], ['caddy']] },
  { name: 'Level 3: pro interior, faster outside', sub: 'Faster heavy interiors, and a quicker wash where there\'s water.', items: [['steamer', 'A canister steamer, to replace the handheld one that broke. Great on cup holders, vents and odors.'], ['proext'], ['bigair'], ['pressure', 'For jobs where the client has water and an outlet.'], ['trim']] },
  { name: 'Boss build', sub: 'Fully self-contained: your own water and power, and paint correction to sell.', items: [['tank', 'A 50 to 100 gallon tank, pump and hose reel, so you never need the client\'s water.'], ['power'], ['polisher', 'So you can sell paint correction.'], ['padkit'], ['rig']] }
];
const levelOf = k => LEVELS.findIndex(l => l.items.some(([x]) => x === k));
const levelDone = l => l.items.filter(([k]) => haveKey(k)).length;
/* what Christian said on Dec 15, 10:29 PM: shop vac, rags, drill and drill brushes, some brushes, squeegees. Chemicals are old, so start fresh. */
const HAVE13 = ['vac', 'rags', 'drill', 'brushes', 'squeegee'];
const r1 = n => Math.round(n * 10) / 10;
const amt = (s, n) => s.unit === 'oz' ? r1(n) + ' oz' : r1(n) + (r1(n) === 1 ? ' piece' : ' pieces');
const supById = id => S.supplies.find(s => s.id === id);
const supByKey = k => S.supplies.find(s => s.key === k);
const haveKey = k => S.supplies.some(s => s.own && s.key === k);
/* 1.18: pieces count too, once they have a low mark */
const isLow = s => s.own && s.low > 0 && s.have <= s.low;
const toGet = () => S.supplies.filter(s => !s.own || isLow(s));
const stepOf = (p, lvl) => (HBCar.STEPS[p] || {})[lvl || 'med'];
/* does supply s get used on part p at this level */
function usesOn(s, p, lvl) {
  if (s.key) { const st = stepOf(p, lvl); return !!st && st.uses.includes(s.key); }
  return s.on.includes(SURF_OF[p]);
}
/* product a set of parts takes, by supply id, from the supplies on hand */
function usage(parts, dirt) {
  const out = {};
  S.supplies.filter(s => s.own && s.per > 0).forEach(s => {
    let n = 0;
    parts.forEach(p => { const lvl = (dirt || {})[p] || 'med'; if (usesOn(s, p, lvl)) n += s.per * DIRT_X[lvl]; });
    if (n > 0) out[s.id] = r1(n);
  });
  return out;
}
/* Keep the shelf in step with the checklist. Each change counts only the parts that changed since last time,
   so product bought later is never charged to a car that was already done, and a part un-marked gives back
   only what this checklist really took. */
function greenNow(ch) {
  const dirt = ch.dirt || {}, cur = {};
  pkgParts(ch).forEach(p => { if (ch.parts[p] === 'green') cur[p] = DIRT_KEYS.includes(dirt[p]) ? dirt[p] : 'med'; });
  return cur;
}
const partUse = (s, p, lvl) => usesOn(s, p, lvl) ? s.per * DIRT_X[lvl] : 0;
function applyUsage(ch) {
  const cur = greenNow(ch), was = ch.counted || {}, used = { ...(ch.used || {}) };
  const changed = [...new Set([...Object.keys(was), ...Object.keys(cur)])].filter(p => was[p] !== cur[p]);
  if (changed.length) S.supplies.forEach(s => {
    if (!s.own || !(s.per > 0)) return;
    const tot = set => r1(Object.entries(set).reduce((n, [p, l]) => n + partUse(s, p, l), 0));
    const want = tot(cur), d = r1(want - tot(was)), had = used[s.id] || 0;
    const move = !want ? -had : d > 0 ? r1(Math.min(d, Math.max(0, s.have))) : -r1(Math.min(-d, had));
    if (!move) return;
    s.have = Math.max(0, r1(s.have - move)); s.updatedAt = now();
    const u = r1(had + move); if (u > 0) used[s.id] = u; else delete used[s.id];
  });
  ch.used = used; ch.counted = cur;
}
/* catalog keys a set of parts needs at a dirt level that aren't on hand */
function missingFor(parts, lvl) {
  const keys = new Set(); parts.forEach(p => { const st = stepOf(p, lvl); if (st) st.uses.forEach(k => keys.add(k)); });
  return CATALOG.map(c => c.key).filter(k => keys.has(k) && !haveKey(k));
}
const bookingPkg = b => guessPkg(b.serviceName || svcName(b.serviceId));
/* what a booking's package will take, and what's short */
function planFor(pkg) {
  const parts = HBCar.PKG[pkg].parts, need = usage(parts, {});
  const short = [], tight = [];
  Object.entries(need).forEach(([id, n]) => { const s = supById(id); if (s.have < n) short.push([s, n]); else if (s.low > 0 && s.have - n <= s.low) tight.push([s, n]); });
  return { need, short, tight, missing: missingFor(parts, 'med') };
}
function planBlock(b) {
  const pkg = bookingPkg(b), name = HBCar.PKG[pkg].name;
  let sup;
  if (!S.supplies.length) sup = `<p class="muted small">Set up your stock and this will warn you before a detail if you're short.</p><button type="button" class="ghost sm" data-act="openStock">Set up stock</button>`;
  else {
    const p = planFor(pkg), w = [];
    if (p.short.length) w.push('Not enough ' + p.short.map(([s, n]) => `${s.name} (${amt(s, s.have)} left, needs about ${amt(s, n)})`).join(', '));
    if (p.missing.length) w.push('Not on hand: ' + p.missing.map(k => catOf(k).name).join(', '));
    const tight = p.tight.length ? `<p class="muted small">Running low after this one: ${esc(p.tight.map(([s]) => s.name).join(', '))}.</p>` : '';
    sup = w.length ? `<ul class="warnlist">${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${tight}<button type="button" class="ghost sm" data-act="openShopping">See the shopping list</button>`
      : `<p class="okline">Stock looks good for this car.</p>${tight}`;
  }
  return `<div class="plan"><div class="planhead"><b>Plan: ${esc(name)}</b><span class="muted small">${esc(PKG_TIME[pkg])}</span></div>${sup}</div>`;
}
function bookingWarnShort(b) {
  if (!S.supplies.length) return '';
  const p = planFor(bookingPkg(b)), names = [...p.short.map(([s]) => s.name), ...p.missing.map(k => catOf(k).name)];
  return names.length ? `<p class="warnline">Short for this car: ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ' and ' + (names.length - 3) + ' more' : ''}</p>` : '';
}
/* the next 7 days of bookings: will the shelf last, or is a shopping trip needed partway */
function weekAhead() {
  const t = today(), d = new Date(); d.setDate(d.getDate() + 6); const end = ymd(d);
  const list = activeBookings().filter(b => b.status === 'booked' && b.date >= t && b.date <= end).sort(byWhen);
  const cum = {}; let runOut = null; const missing = new Set();
  list.forEach((b, i) => {
    const pkg = bookingPkg(b), need = usage(HBCar.PKG[pkg].parts, {});
    missingFor(HBCar.PKG[pkg].parts, 'med').forEach(k => missing.add(k));
    Object.entries(need).forEach(([id, n]) => {
      cum[id] = r1((cum[id] || 0) + n); const s = supById(id);
      if (!runOut && cum[id] > s.have) runOut = { s, b, i };
    });
  });
  const after = Object.entries(cum).map(([id, n]) => [supById(id), n]).filter(([s, n]) => s.low > 0 && s.have >= n && s.have - n <= s.low);
  return { list, runOut, missing: CATALOG.map(c => c.key).filter(k => missing.has(k)), after, total: cum };
}
function weekText(wk) {
  if (!wk.list.length) return { warn: false, line: 'No bookings in the next 7 days.' };
  const n = wk.list.length, jobs = n + (n === 1 ? ' job' : ' jobs');
  if (wk.runOut) {
    const { s, b, i } = wk.runOut, who = firstName(b.client || '') || 'the client';
    if (i === 0) return { warn: true, line: `${jobs} in the next 7 days. You don't have enough ${s.name} for your next one (${who}, ${dayLabel(b.date)}), so restock before it.` };
    return { warn: true, line: `${jobs} in the next 7 days. You'll run out of ${s.name} before ${who}'s job on ${dayLabel(b.date)}, so plan a shopping trip partway through the week.` };
  }
  if (wk.missing.length) return { warn: true, line: `${jobs} in the next 7 days. Not on hand for them: ${wk.missing.map(k => catOf(k).name).slice(0, 3).join(', ')}${wk.missing.length > 3 ? ' and ' + (wk.missing.length - 3) + ' more' : ''}.` };
  return { warn: false, line: `${jobs} in the next 7 days, and your stock covers them.` + (wk.after.length ? ` You'll be low on ${wk.after.map(([s]) => s.name).join(', ')} after.` : '') };
}
function renderSupCard() {
  const card = $('#supCard'); if (!card) return;
  if (!S.supplies.length) { card.innerHTML = `<h3 style="margin:0">Stock</h3><p class="muted small" style="margin:4px 0 0">Keep what you have and what to buy, and get a warning before a detail when you're short.</p><div class="btnrow"><button type="button" data-act="openStock">Set up stock</button></div>`; return; }
  const wk = weekText(weekAhead()), low = lowNow(), get = toGet().length + low.filter(x => x.from === 'towel').length;
  const tl = towelHomeLine(), line = wk.warn ? wk.line : low.length ? `Low on ${low.slice(0, 3).map(s => s.name).join(', ')}.` : tl || wk.line;
  card.innerHTML = `<div class="save-top"><h3 style="margin:0">Stock</h3><button type="button" class="ghost sm" data-act="${get ? 'openShopping' : 'openStock'}">${get ? 'Shopping list · ' + get : 'Open'}</button></div><p class="${wk.warn || low.length || tl ? 'warnline' : 'muted small'}" style="margin:6px 0 0">${esc(line)}</p>`;
}

/* the Stock tab */
let supTab = 'have', editingSup = null, supKind = 'chem', supOwn = true, supOn = [];
function openStock(tab) { if (openEl) closeSheet(); curCheck = null; supTab = tab || 'have'; if (view === 'stock') render(); else location.hash = '#stock'; }
function supRow(s) {
  const pct = s.unit === 'oz' && s.size > 0 ? Math.min(100, s.have / s.size * 100) : null;
  const level = s.unit === 'oz' ? `${amt(s, s.have)}${s.size ? ' of ' + amt(s, s.size) : ''}` : s.have > 0 || s.low > 0 ? amt(s, s.have) : 'Have it';
  return `<div class="suprow${isLow(s) ? ' low' : ''}"><button type="button" class="supname" data-sup="${esc(s.id)}"><b>${esc(s.name)}</b><span class="muted small">${esc(level)}${isLow(s) ? ' · <span class="flag">Low</span>' : ''}</span>` +
    (pct === null ? '' : `<span class="supbar"><i style="width:${pct.toFixed(0)}%"></i></span>`) + `</button>` +
    (s.unit === 'oz' ? `<button type="button" class="ghost sm" data-act="supRefill" data-sid="${esc(s.id)}">Refilled</button>` : '') + `</div>`;
}
function getRow(s) {
  const c = s.key && catOf(s.key);
  const p = !s.own && pickOf(s.key), why = s.own ? `Low: ${amt(s, s.have)} left` : p && p[0] !== 'No proven pick yet' ? 'Pick: ' + p[0] + (p[3] ? ', ' + p[3] : '') : (c && c.why) || KINDS[s.kind];
  return `<div class="suprow"><button type="button" class="supname" data-sup="${esc(s.id)}"><b>${esc(s.name)}</b><span class="muted small">${esc(why)}</span></button><button type="button" class="sm" data-act="supGot" data-sid="${esc(s.id)}">Got it</button></div>`;
}
function buildRow([key, note]) {
  const u = catOf(key), s = supByKey(key), why = note || u.why;
  const worth = u.kind === 'tool' && !(s && s.own) ? `<button type="button" class="ghost sm" data-act="worthOpen" data-key="${key}">Worth owning?</button>` : '';
  const state = s ? (s.own ? '<span class="tag ok">Have it</span>' : `<div class="mini"><span class="tag">On your list</span>${worth}</div>`) :
    `<div class="mini"><button type="button" class="sm" data-act="upAdd" data-key="${key}">Add to list</button><button type="button" class="ghost sm" data-act="upHave" data-key="${key}">I have it</button>${worth}</div>`;
  const p = pickOf(key), pick = p ? `<div class="pick"><span class="small">Pick: <b>${esc(p[0])}</b></span>${p[1] ? `<span class="small">Mix: ${esc(p[1])}</span>` : ''}<span class="muted small">${esc(p[2])}</span>${p[3] ? `<span class="muted small">${esc(p[3])}</span>` : ''}</div>` : '';
  return `<div class="uprow${s && s.own ? ' have' : ''}"><b>${esc(s ? s.name : u.name)}</b>${why ? `<p class="muted small">${esc(why)}</p>` : ''}${pick}${state}</div>`;
}
let buildLvl = -1;
function renderBuild() {
  if (buildLvl < 0) { const i = LEVELS.findIndex(l => levelDone(l) < l.items.length); buildLvl = i < 0 ? LEVELS.length - 1 : i; }
  const l = LEVELS[buildLvl], done = levelDone(l), left = l.items.filter(([k]) => !supByKey(k)).length;
  const set = S.settings.build13 ? '' : `<div class="autofill buildset"><b>Start from what you told me</b><p class="muted small" style="margin:4px 0 8px">Marks your shop vac, rags, drill, brushes and squeegees as on hand, and puts fresh chemicals and the rest of the starter kit on your list. Anything you added yourself stays as it is.</p><button type="button" data-act="buildSet">Set my stock to this</button></div>`;
  return set + `<div class="lvlchips" role="tablist">${LEVELS.map((x, i) => `<button type="button" data-lvl="${i}" class="${i === buildLvl ? 'on' : ''}"><b>${i === 3 ? 'Boss' : i ? 'Level ' + (i + 1) : 'Starter'}</b><span>${levelDone(x)}/${x.items.length}</span></button>`).join('')}</div>` +
    `<div class="lvlhead"><h3>${esc(l.name)}</h3><p class="muted small">${esc(l.sub)}</p><div class="lvlbar" aria-label="${done} of ${l.items.length} on hand"><i style="width:${(done / l.items.length * 100).toFixed(0)}%"></i></div><p class="small">${done === l.items.length ? 'You have everything in this level.' : `${done} of ${l.items.length} on hand.`}</p></div>` +
    l.items.map(buildRow).join('') +
    (left ? `<div class="docacts"><button type="button" class="ghost" data-act="lvlAdd">Add the other ${left} to my list</button></div>` : '');
}
function lvlAdd() {
  const add = LEVELS[buildLvl].items.filter(([k]) => !supByKey(k)).map(([k]) => fromCat(catOf(k), false));
  S.supplies.push(...add); persist(); render();
  toast(`Added ${add.length} to To get.`, 'Undo', () => { S.supplies = S.supplies.filter(s => !add.includes(s)); persist(); render(); });
}
function buildSet() {
  const before = S.supplies.map(s => ({ ...s, on: [...s.on] }));
  let have = 0, get = 0;
  LEVELS[0].items.forEach(([k]) => {
    const own = HAVE13.includes(k), s = supByKey(k);
    if (!s) { S.supplies.push(fromCat(catOf(k), own)); own ? have++ : get++; return; }
    if (own) { if (!s.own) s.own = true; have++; }
    else { s.own = false; if (s.unit === 'oz') s.have = 0; get++; }
    s.updatedAt = now();
  });
  S.settings.build13 = true; buildLvl = 0; persist(); render();
  toast(`${have} on hand, ${get} on your list.`, 'Undo', () => { S.supplies = before; delete S.settings.build13; persist(); render(); });
}
const fullMissing = () => missingFor(HBCar.PKG.full.parts, 'heavy').filter(k => !supByKey(k));
function renderStock() {
  const get = toGet();
  const lowL = lowNow(), getN = get.length + lowL.filter(x => x.from === 'towel').length;
  $('#supTabs').innerHTML = [['have', 'On hand'], ['get', 'To get' + (getN ? ' (' + getN + ')' : '')], ['up', 'Build'], ['towels', 'Towels']].map(([k, n]) => `<button type="button" data-stab="${k}" class="${supTab === k ? 'on' : ''}">${n}</button>`).join('');
  const wk = weekAhead(), wt = weekText(wk), wc = $('#weekCard');
  wc.hidden = !S.supplies.length;
  wc.innerHTML = S.supplies.length ? `<h3 style="margin:0">Next 7 days</h3><p class="${wt.warn ? 'warnline' : 'muted'}" style="margin:6px 0 0">${esc(wt.line)}</p>` +
    (Object.keys(wk.total).length ? `<ul class="uselist">${Object.entries(wk.total).map(([id, n]) => { const s = supById(id); return `<li><span>${esc(s.name)}</span><b class="${n > s.have ? 'neg' : ''}">needs ${esc(amt(s, n))}, have ${esc(amt(s, s.have))}</b></li>`; }).join('')}</ul><p class="muted small">Counted at medium dirt for each booking's package.</p>` : '') : '';
  const missing = fullMissing();
  let h = '';
  if (supTab === 'towels') h = renderTowels();
  else if (!S.supplies.length && supTab === 'get' && lowL.length) h = lowBlock(lowL);
  else if (!S.supplies.length && supTab !== 'up') h = `<div class="empty">Nothing here yet.<br><br><button type="button" data-act="buildSet">Start from what you told me: shop vac, rags, drill, brushes and squeegees, plus the starter kit to get</button><br><br><button type="button" class="ghost" data-act="supSeed">Or add everything the checklist uses</button><p class="muted small" style="margin:10px 0 0">You can change or delete any of it. The amounts are starting guesses.</p></div>`;
  else if (supTab === 'have') {
    const mine = S.supplies.filter(s => s.own);
    h = (mine.length ? Object.entries(KINDS).map(([k, n]) => { const l = mine.filter(s => s.kind === k).sort((a, b) => a.name.localeCompare(b.name)); return l.length ? `<h4 class="suph">${esc(n)}</h4>${l.map(supRow).join('')}` : ''; }).join('')
      : '<div class="empty">Nothing marked as on hand yet.</div>') + `<div class="docacts"><button type="button" class="ghost" data-act="supAdd">Add a supply</button></div>`;
  } else if (supTab === 'get') {
    const buy = get.filter(s => !s.own);
    const pos = s => { const i = levelOf(s.key); return i < 0 ? 999 : i * 100 + LEVELS[i].items.findIndex(([k]) => k === s.key); };
    const groups = LEVELS.map((l, i) => [l.name, buy.filter(s => s.key && levelOf(s.key) === i).sort((a, b) => pos(a) - pos(b))]).concat([['Other things you added', buy.filter(s => !s.key || levelOf(s.key) < 0)]]).filter(([, l]) => l.length);
    h = (missing.length ? `<div class="autofill"><p class="muted small" style="margin:0 0 8px">${missing.length} ${missing.length === 1 ? 'thing the checklist steps use isn\'t' : 'things the checklist steps use aren\'t'} on hand or on this list.</p><button type="button" data-act="supFill">Add ${missing.length === 1 ? 'it' : 'them'} to the list</button></div>` : '') +
      lowBlock(lowL) +
      groups.map(([n, l]) => `<h4 class="suph">${esc(n)}</h4>` + l.map(getRow).join('')).join('') +
      (get.length || lowL.length ? '' : missing.length ? '' : '<div class="empty">Nothing to get right now.</div>') +
      `<div class="docacts">${get.length ? '<button type="button" class="ghost" data-act="supCopy">Copy the list</button>' : ''}<button type="button" class="ghost" data-act="supAddGet">Add something</button></div>`;
  } else h = renderBuild();
  $('#supList').innerHTML = h;
}
function supChips() {
  $('#supKind').innerHTML = Object.entries(KINDS).map(([k, n]) => `<button type="button" class="chip${supKind === k ? ' on' : ''}" data-skind="${k}">${esc(n)}</button>`).join('');
  $('#supOwnSeg').innerHTML = `<button type="button" data-sown="1" class="${supOwn ? 'on' : ''}">I have it</button><button type="button" data-sown="0" class="${supOwn ? '' : 'on'}">Need to get it</button>`;
  $('#supOn').innerHTML = Object.entries(SURF).map(([k, n]) => `<button type="button" class="chip${supOn.includes(k) ? ' on' : ''}" data-son="${k}">${esc(n)}</button>`).join('');
}
function openSupEdit(s, own) {
  editingSup = s || null; const f = $('#supForm').elements;
  $('#supForm').reset();
  f.name.value = s ? s.name : ''; f.unit.value = s ? s.unit : 'oz';
  f.have.value = s && s.have ? s.have : ''; f.size.value = s && s.size ? s.size : ''; f.low.value = s && s.low ? s.low : ''; f.per.value = s && s.per ? s.per : '';
  supKind = s ? s.kind : 'chem'; supOwn = s ? s.own : own !== false; supOn = s ? [...s.on] : [];
  $('#supTitle').textContent = s ? 'Edit supply' : 'Add a supply';
  $('#delSup').hidden = !s;
  $('#supOnField').hidden = !!(s && s.key);
  $('#supStepNote').hidden = !(s && s.key);
  supChips(); openSheet('#supEdit');
}
function saveSup(e) {
  e.preventDefault();
  const f = $('#supForm').elements, name = f.name.value.trim(); if (!name) { toast('Give it a name.'); return; }
  const n = v => { const x = parseFloat(v); return Number.isFinite(x) && x > 0 ? r1(x) : 0; };
  const s = editingSup || { id: uid(), key: '', createdAt: now() };
  Object.assign(s, { name, kind: supKind, unit: f.unit.value === 'count' ? 'count' : 'oz', have: n(f.have.value), size: n(f.size.value), low: n(f.low.value), own: supOwn, on: supOn.filter(x => SURF[x]), per: n(f.per.value), updatedAt: now() });
  if (s.own && !s.have && s.size && !editingSup) s.have = s.size;
  const added = !editingSup; if (added) S.supplies.push(s);
  persist(); closeSheet(); render();
  toast(added ? name + ' added.' : 'Saved.');
}
function supSnapshot(s, fn) { const old = { ...s }; fn(); s.updatedAt = now(); persist(); render(); return () => { Object.assign(s, old); persist(); render(); }; }
function supGot(s) {
  /* 1.18: pieces with a low mark and no full size need the new count typed in */
  if (s.own && s.unit === 'count' && s.low > 0 && !(s.size > s.have)) { openSupEdit(s); toast('Type how many you have now.'); return; }
  const undo = supSnapshot(s, () => { s.own = true; if (s.unit === 'oz') s.have = s.size || s.have; else if (!s.have && s.size) s.have = s.size; });
  toast(s.name + ' is on the shelf now.', 'Undo', undo);
}
function supRefill(s) {
  const undo = supSnapshot(s, () => { s.have = s.size || s.have; });
  toast(s.name + ' refilled' + (s.size ? ' to ' + amt(s, s.size) : '') + '.', 'Undo', undo);
}
async function supCopy() {
  const text = 'Detailing shopping list\n' + toGet().map(s => { const p = pickOf(s.key); return '- ' + s.name + (s.own ? ' (running low)' : '') + (p && p[0] !== 'No proven pick yet' ? ' (pick: ' + p[0] + ')' : ''); }).join('\n');
  try { await navigator.clipboard.writeText(text); toast('Shopping list copied. Paste it in Notes or Reminders.'); }
  catch (e) { toast('Copying didn\'t work on this phone.'); }
}
const fromCat = (c, own) => ({ id: uid(), key: c.key, name: c.name, kind: c.kind, unit: c.unit, have: own && c.unit === 'oz' ? c.size : 0, size: c.size, low: c.low, own, on: [], per: c.per, createdAt: now(), updatedAt: now() });
/* what Christian said he has on Dec 15: a vacuum, chemicals (taken as an all-purpose interior cleaner), rags, brushes and agitators, spray bottles */
const HAS = ['vac', 'apc', 'towels', 'brushes', 'sprayers'];
function supSeed() {
  if (S.supplies.length) return;
  S.supplies = CATALOG.map(c => fromCat(c, HAS.includes(c.key)));
  persist(); render();
  toast(`Added ${HAS.length} things you have and ${CATALOG.length - HAS.length} the checklist needs. Tap any of them to change it.`);
}
function supFill() {
  const add = fullMissing().map(k => fromCat(catOf(k), false));
  S.supplies.push(...add); persist(); render();
  toast(`Added ${add.length} to your shopping list.`, 'Undo', () => { S.supplies = S.supplies.filter(s => !add.includes(s)); persist(); render(); });
}
function upAdd(key, own) {
  const u = catOf(key); if (!u || supByKey(key)) return;
  const s = fromCat(u, own); S.supplies.push(s); persist(); render();
  toast(own ? u.name + ' is on the shelf.' : u.name + ' added to To get.', 'Undo', () => { S.supplies = S.supplies.filter(x => x !== s); persist(); render(); });
}
function cleanSupply(x) {
  if (!x || typeof x.id !== 'string' || typeof x.name !== 'string' || !x.name.trim()) return null;
  const n = v => { const y = Number(v); return Number.isFinite(y) && y > 0 ? r1(y) : 0; };
  return { id: x.id, key: typeof x.key === 'string' && catOf(x.key) ? x.key : '', name: x.name.slice(0, 120), kind: KINDS[x.kind] ? x.kind : 'chem', unit: x.unit === 'count' ? 'count' : 'oz', have: n(x.have), size: n(x.size), low: n(x.low), own: x.own !== false,
    on: Array.isArray(x.on) ? x.on.filter(k => SURF[k]) : [], per: n(x.per), createdAt: typeof x.createdAt === 'string' ? x.createdAt : now(), updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : now() };
}
/* the steps for a part at a level, and anything they use that isn't on hand */
function stepHtml(id, lvl, label) {
  const st = stepOf(id, lvl); if (!st) return '';
  const miss = S.supplies.length ? st.uses.filter(k => !haveKey(k)) : [], better = st.better.filter(k => !haveKey(k));
  return `<p class="ckstep">${label ? `<b>${esc(label)}:</b> ` : ''}${esc(st.text)}</p>` +
    (miss.length ? `<p class="warnline small">Not on hand: ${esc(miss.map(k => catOf(k).name).join(', '))}</p>` : '') +
    (better.length && lvl === 'heavy' ? `<p class="muted small">Easier with: ${esc(better.map(k => catOf(k).name).join(', '))}</p>` : '');
}
/* what the done parts took, shown on the checklist */
function useBlock(ch) {
  if (!S.supplies.some(s => s.own)) return `<h4 class="suph">Product used on this car</h4><p class="muted small">Set up your stock and the dirt marks will count what you used.</p><button type="button" class="ghost sm" data-act="openStock">Set up stock</button>`;
  const used = Object.entries(ch.used || {}).map(([id, n]) => [supById(id), n]).filter(([s]) => s);
  return `<h4 class="suph">Product used on this car</h4>` + (used.length ? `<ul class="uselist">${used.map(([s, n]) => `<li><span>${esc(s.name)}</span><b>${esc(amt(s, n))}</b></li>`).join('')}</ul><p class="muted small">Taken off your stock as parts turn green. Light counts half, heavy counts double.</p>`
    : '<p class="muted small">Nothing counted yet. It adds up as parts turn green.</p>');
}

/* ---------- 1.8.2 staying up to date ----------
   version.json says which version is published. The offline cache never keeps it, so even an old copy reads the
   real answer. If this copy is older and the normal update doesn't take over within a few seconds, clear the
   app's offline files (never your jobs, which live in separate storage) and load the newest version. */
const verNum = v => String(v || '').split('.').map(n => parseInt(n, 10) || 0);
function newerThan(a, b) { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }
async function liveVersion() {
  try { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; const j = await r.json(); return typeof j.version === 'string' ? j.version : null; } catch (e) { return null; }
}
let updating = false, lastLive = 0;
async function freshStart() {
  if (updating) return; updating = true;
  toast('Updating Home Base. Your jobs stay put.');
  await new Promise(r => setTimeout(r, 700)); /* let the last save finish */
  try { if (navigator.serviceWorker) { const mine = new URL('./', location.href).href, regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.filter(r => r.scope.startsWith(mine)).map(r => r.unregister())); } } catch (e) {}
  try { if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.filter(k => k.startsWith('hb-')).map(k => caches.delete(k))); } } catch (e) {}
  location.reload();
}
async function checkLive(manual) {
  if (inFrame || updating) return;
  if (!manual && Date.now() - lastLive < 60000) return; lastLive = Date.now();
  if (navigator.onLine === false) { if (manual) toast('No signal right now. Try again when you have service.'); return; }
  const live = await liveVersion();
  if (!live) { if (manual) toast('Couldn\'t reach the Home Base site. Try again in a minute.'); return; }
  $('#liveVer').textContent = newerThan(live, VERSION) ? 'Version ' + live + ' is out.' : 'This is the newest version.';
  if (!newerThan(live, VERSION)) { if (manual) toast('You have the newest version, ' + VERSION + '.'); return; }
  /* give the normal update a chance first */
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (e) {}
  if (!manual) {
    await new Promise(r => setTimeout(r, 8000));
    const last = +localStorage.getItem('hbFresh') || 0;
    if (Date.now() - last < 10 * 60000) return; /* tried a few minutes ago; don't loop */
    localStorage.setItem('hbFresh', String(Date.now()));
  }
  if (openEl) { toast('Version ' + live + ' is ready. Tap Update when you\'re done with this form.', 'Update', freshStart); return; }
  freshStart();
}

/* ---------- 1.12 before and after photos ----------
   Pictures live in their own IndexedDB database ('homebase-photos'), not in the saved state, so the state stays small.
   A job keeps a list of { id, kind, at }. Photos taken while the timer runs ride on S.timer until the job is saved.
   Unused pictures (a job form that was cancelled) are cleaned up the next time the app opens. */
const PH = 'photos', PH_MAX = 1600, PH_THUMB = 320;
const thumbs = new Map();
let pickFor = null, viewList = [], viewAt = 0, viewCtx = null;
let phDb = null;
function phdb() {
  if (phDb) return phDb;
  phDb = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open('homebase-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(PH, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(e => { phDb = null; throw e; });
  return phDb;
}
async function phStore(mode) { const db = await phdb(); return db.transaction(PH, mode).objectStore(PH); }
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function phPut(rec) { const st = await phStore('readwrite'); await reqP(st.put(rec)); thumbs.set(rec.id, rec.thumb); }
async function phGet(id) { try { return await reqP((await phStore('readonly')).get(id)); } catch (e) { return null; } }
async function phDel(id) { thumbs.delete(id); try { await reqP((await phStore('readwrite')).delete(id)); } catch (e) {} }
async function phAll() { try { return await reqP((await phStore('readonly')).getAll()); } catch (e) { return []; } }
async function phThumb(id) {
  if (thumbs.has(id)) return thumbs.get(id);
  const r = await phGet(id); const t = r ? r.thumb || r.data : ''; if (t) thumbs.set(id, t); return t;
}
function usedPhotoIds() {
  const ids = new Set();
  S.jobs.forEach(j => (j.photos || []).forEach(p => ids.add(p.id)));
  ((S.timer && S.timer.photos) || []).forEach(p => ids.add(p.id));
  return ids;
}
async function sweepPhotos() {
  try {
    const keep = usedPhotoIds(), st = await phStore('readwrite'), keys = await reqP(st.getAllKeys());
    keys.filter(k => !keep.has(k)).forEach(k => st.delete(k));
  } catch (e) {}
}
/* shrink a picture from the camera to a phone-friendly JPEG and a small thumbnail */
function loadImg(file) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => res([im, u]); im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); }; im.src = u; });
}
async function shrinkImage(file) {
  const [im, u] = await loadImg(file);
  try {
    const draw = max => { const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; };
    const big = draw(PH_MAX);
    return { data: big.toDataURL('image/jpeg', 0.82), thumb: draw(PH_THUMB).toDataURL('image/jpeg', 0.7), w: big.width, h: big.height };
  } finally { URL.revokeObjectURL(u); }
}
function pickPhotos(target, kind) {
  if (!('indexedDB' in window)) { toast('This browser can\'t keep photos. Open Home Base from its home screen icon.'); return; }
  pickFor = { target, kind };
  const inp = $('#photoPick'); inp.value = ''; inp.click();
}
async function addPicked(files) {
  const pf = pickFor; pickFor = null; if (!pf || !files.length) return;
  const list = pf.target === 'timer' ? (tmr() ? (S.timer.photos ||= []) : null) : pf.target === 'form' ? form.photos : (wrapJob && S.jobs.find(j => j.id === wrapJob.id)) ? (S.jobs.find(j => j.id === wrapJob.id).photos ||= []) : null;
  if (!list) return;
  let added = 0;
  if (files.length > 1) toast('Adding ' + files.length + ' photos…');
  for (const f of files) {
    if (!/^image\//.test(f.type || 'image/')) continue;
    try {
      const p = await shrinkImage(f), id = uid(), at = now();
      await phPut({ id, kind: pf.kind, at, data: p.data, thumb: p.thumb, w: p.w, h: p.h });
      list.push({ id, kind: pf.kind, at }); added++;
    } catch (e) {}
  }
  if (!added) { toast('That photo couldn\'t be added. Try taking it again.'); return; }
  if (pf.target === 'wrap') { const j = S.jobs.find(x => x.id === wrapJob.id); if (j) j.updatedAt = now(); }
  if (pf.target !== 'form') persist();
  askPersist();
  toast(plural(added, pf.kind + ' photo', pf.kind + ' photos') + ' added' + (pf.target === 'form' ? '. Save the job to keep ' + (added === 1 ? 'it' : 'them') + '.' : '.'));
  if (pf.target === 'form') renderFormPhotos(); else if (pf.target === 'wrap') renderWrapPhotos(); else renderTimer();
}
function stripHtml(list, ctx) {
  return list.map((p, i) => `<button type="button" class="phthumb" data-phview="${i}" data-phctx="${ctx}" aria-label="${esc(p.kind === 'after' ? 'After' : 'Before')} photo"><img data-phid="${esc(p.id)}" alt=""><span>${p.kind === 'after' ? 'After' : 'Before'}</span></button>`).join('');
}
function fillThumbs(root) {
  (root || document).querySelectorAll('img[data-phid]').forEach(async im => { if (im.getAttribute('src')) return; const t = await phThumb(im.dataset.phid); if (t) im.src = t; else im.closest('.phthumb')?.classList.add('gone'); });
}
const byKind = list => [...list.filter(p => p.kind !== 'after'), ...list.filter(p => p.kind === 'after')];
function renderFormPhotos() {
  const el = $('#jobPhotos'); if (!el) return;
  const list = byKind(form.photos || []);
  el.innerHTML = (list.length ? `<div class="phstrip">${stripHtml(list, 'form')}</div>` : '') +
    `<div class="btnrow tight"><button type="button" class="ghost sm" data-act="phAdd" data-phfor="form" data-phkind="before">Add before</button><button type="button" class="ghost sm" data-act="phAdd" data-phfor="form" data-phkind="after">Add after</button></div>` +
    (list.length ? '' : `<p class="muted small" style="margin:6px 0 0">Before photos show any damage that was already there. After photos are good for your booking site.</p>`);
  fillThumbs(el);
}
function renderWrapPhotos() {
  const el = $('#wrapPhotos'); if (!el) return;
  const j = wrapJob && S.jobs.find(x => x.id === wrapJob.id); if (!j) { el.innerHTML = ''; return; }
  const list = byKind(j.photos || []), hasAfter = list.some(p => p.kind === 'after');
  el.innerHTML = `<h3 class="sp">Photos</h3>${list.length ? `<div class="phstrip">${stripHtml(list, 'wrap')}</div>` : ''}<div class="btnrow tight"><button type="button" class="${hasAfter ? 'ghost ' : ''}sm" data-act="phAdd" data-phfor="wrap" data-phkind="after">${hasAfter ? 'Add more after photos' : 'Add after photos'}</button>${list.some(p => p.kind !== 'after') ? '' : `<button type="button" class="ghost sm" data-act="phAdd" data-phfor="wrap" data-phkind="before">Add before</button>`}${list.length ? `<button type="button" class="ghost sm" data-act="postJob" data-jid="${esc(j.id)}">Post to social</button>` : ''}</div>`;
  fillThumbs(el);
}
function clientPhotos(c) {
  return S.jobs.filter(j => j.clientId === c.id && (j.photos || []).length).sort((a, b) => b.date.localeCompare(a.date)).flatMap(j => byKind(j.photos).map(p => ({ ...p, jobId: j.id })));
}
function renderClientPhotos(c) {
  const el = $('#clientPhotos'); if (!el) return;
  const list = c ? clientPhotos(c) : [];
  el.innerHTML = list.length ? `<h3 class="sp">Photos</h3><div class="phstrip">${stripHtml(list.slice(0, 24), 'client')}</div>${list.length > 24 ? `<p class="muted small" style="margin:6px 0 0">${list.length - 24} more on their older jobs.</p>` : ''}` : '';
  fillThumbs(el);
}
/* full screen viewer, drawn over whatever sheet is open */
function phListFor(ctx) {
  if (ctx === 'form') return byKind(form.photos || []);
  if (ctx === 'wrap') { const j = wrapJob && S.jobs.find(x => x.id === wrapJob.id); return j ? byKind(j.photos || []) : []; }
  if (ctx === 'client') return editingClient ? clientPhotos(editingClient).slice(0, 24) : [];
  return [];
}
async function openViewer(ctx, i) {
  viewCtx = ctx; viewList = phListFor(ctx); viewAt = Math.max(0, Math.min(i, viewList.length - 1));
  if (!viewList.length) return;
  $('#photoView').hidden = false; await drawViewer();
}
function photoJob(p) { return p.jobId ? S.jobs.find(j => j.id === p.jobId) : viewCtx === 'wrap' ? wrapJob : viewCtx === 'form' ? editingJob : null; }
async function drawViewer() {
  const p = viewList[viewAt]; if (!p) { closeViewer(); return; }
  const rec = await phGet(p.id), j = photoJob(p);
  const im = $('#pvImg'); im.src = rec ? rec.data : ''; im.alt = (p.kind === 'after' ? 'After' : 'Before') + ' photo';
  const when = new Date(p.at || Date.now());
  $('#pvCap').textContent = [(p.kind === 'after' ? 'After' : 'Before'), j && j.client, when.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })].filter(Boolean).join(' · ');
  $('#pvCount').textContent = viewList.length > 1 ? (viewAt + 1) + ' of ' + viewList.length : '';
  $('#pvPrev').disabled = viewAt === 0; $('#pvNext').disabled = viewAt >= viewList.length - 1;
  $('#pvDel').hidden = viewCtx === 'client';
  if (!rec) $('#pvCap').textContent += ' · This photo is missing from this phone.';
}
function closeViewer() { $('#photoView').hidden = true; $('#pvImg').removeAttribute('src'); viewList = []; }
async function sharePhoto() {
  const p = viewList[viewAt], rec = p && await phGet(p.id); if (!rec) return;
  try {
    const bin = atob(rec.data.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const j = photoJob(p), name = ['spring-cleaning', p.kind, j && j.client ? j.client.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : '', (p.at || '').slice(0, 10)].filter(Boolean).join('-') + '.jpg';
    const file = new File([u8], name, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const a = document.createElement('a'); a.href = rec.data; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { if (!e || e.name !== 'AbortError') toast('Press and hold the photo to save or share it.'); }
}
async function removePhoto() {
  const p = viewList[viewAt]; if (!p) return;
  if (!await confirmBox('Remove this ' + (p.kind === 'after' ? 'after' : 'before') + ' photo?', 'Remove')) return;
  if (viewCtx === 'form') { form.photos = form.photos.filter(x => x.id !== p.id); renderFormPhotos(); }
  else if (viewCtx === 'wrap') { const j = S.jobs.find(x => x.id === wrapJob.id); if (j) { j.photos = (j.photos || []).filter(x => x.id !== p.id); j.updatedAt = now(); persist(); await phDel(p.id); } renderWrapPhotos(); }
  viewList = phListFor(viewCtx); viewAt = Math.min(viewAt, viewList.length - 1);
  if (!viewList.length) closeViewer(); else drawViewer();
}

/* ---------- 1.14 posting to social media ----------
   A web app can't sign in to Instagram or Facebook, so posting goes through the phone's share sheet:
   Home Base gets the photos and a caption ready, and you pick the app and tap Post there. Nothing posts by itself. */
const SOCIAL = [
  ['ig', 'Instagram', h => 'https://instagram.com/' + h],
  ['fb', 'Facebook', h => 'https://facebook.com/' + h],
  ['tt', 'TikTok', h => 'https://www.tiktok.com/@' + h],
  ['gb', 'Google', null]
];
function socialUrl(key) {
  const raw = String(S.settings.biz[key] || '').trim(); if (!raw) return '';
  const row = SOCIAL.find(x => x[0] === key);
  if (/^@?[a-z0-9._-]+$/i.test(raw) && !/\.(com|net|org|co|me|page)$/i.test(raw) && row[2]) return row[2](raw.replace(/^@/, ''));
  return safeUrl(raw);
}
function socialLinksHtml() {
  const l = SOCIAL.map(([k, n]) => [n, socialUrl(k)]).filter(([, u]) => u);
  return l.length ? `<div class="btnrow tight sociallinks">${l.map(([n, u]) => `<a class="btn ghost sm" href="${esc(u)}" target="_blank" rel="noopener">Open ${esc(n)}</a>`).join('')}</div>` : '';
}
function renderSocialLinks() { const el = $('#socialLinks'); if (el) el.innerHTML = socialLinksHtml(); }
let postJob = null, postSel = [], postFiles = null, postBuild = 0;
const latestPhotoJob = () => S.jobs.filter(j => (j.photos || []).length).sort((a, b) => (b.date + (b.updatedAt || '')).localeCompare(a.date + (a.updatedAt || '')))[0] || null;
function postCaption(j) {
  const b = S.settings.biz, svc = (j.serviceName || 'detail').replace(/\s*\(.*\)\s*$/, '');
  const t = fillIn(b.postText || BIZ_DEFAULT.postText, { service: svc.toLowerCase(), vehicle: j.vehicle || 'car', site: b.site || '', business: b.name || 'Spring Cleaning', tags: b.tags || '' });
  return t.split('\n').filter((line, i, a) => !/:\s*$/.test(line) || line.trim() === '').join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function openPost(jobId) {
  const j = jobId ? S.jobs.find(x => x.id === jobId) : latestPhotoJob();
  if (!j || !(j.photos || []).length) { toast('Add before or after photos to a job first. Then you can post it.'); return; }
  postJob = j;
  const list = byKind(j.photos), before = list.filter(p => p.kind !== 'after'), after = list.filter(p => p.kind === 'after');
  postSel = [before[0], after[after.length - 1]].filter(Boolean).map(p => p.id);
  if (!postSel.length) postSel = [list[0].id];
  $("#postFor").textContent = [j.vehicle, j.serviceName, dayLabel(j.date)].filter(Boolean).join(' · ');
  $('#postText').value = postCaption(j);
  $('#postCombo').checked = true;
  $('#postLinks').innerHTML = socialLinksHtml() ? '<h3 class="sp">Your pages</h3>' + socialLinksHtml() : '<p class="muted small">Add your Instagram, Facebook and TikTok under More, Social media, to open them from here.</p>';
  renderPostPics(); openSheet('#postSheet');
}
function renderPostPics() {
  const j = postJob; if (!j) return;
  const list = byKind(j.photos), sel = new Set(postSel);
  $('#postPics').innerHTML = list.map(p => `<button type="button" class="ppick${sel.has(p.id) ? ' on' : ''}" data-ppick="${esc(p.id)}" aria-pressed="${sel.has(p.id)}"><img data-phid="${esc(p.id)}" alt=""><span>${p.kind === 'after' ? 'After' : 'Before'}</span><i>${sel.has(p.id) ? postSel.indexOf(p.id) + 1 : ''}</i></button>`).join('');
  fillThumbs($('#postPics'));
  const chosen = list.filter(p => sel.has(p.id)), both = chosen.some(p => p.kind === 'after') && chosen.some(p => p.kind !== 'after');
  $('#postComboRow').hidden = !both;
  preparePost();
}
function togglePostPic(id) {
  postSel = postSel.includes(id) ? postSel.filter(x => x !== id) : [...postSel, id];
  renderPostPics();
}
const dataToFile = (data, name) => { const bin = atob(data.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new File([u8], name, { type: 'image/jpeg' }); };
const imgFrom = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
/* one tall picture: before on top, after below, each cropped to fill its half */
async function comboImage(beforeData, afterData) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext && c.getContext('2d'); if (!x) return null;
  const [a, b] = await Promise.all([imgFrom(beforeData), imgFrom(afterData)]);
  const half = 675;
  [[a, 0, 'BEFORE'], [b, half, 'AFTER']].forEach(([im, top, label]) => {
    const k = Math.max(1080 / im.naturalWidth, half / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    x.save(); x.beginPath(); x.rect(0, top, 1080, half); x.clip(); x.drawImage(im, (1080 - w) / 2, top + (half - h) / 2, w, h); x.restore();
    x.font = '800 44px system-ui, -apple-system, sans-serif'; const tw = x.measureText(label).width;
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(28, top + 28, tw + 48, 70); x.fillStyle = '#fff'; x.fillText(label, 52, top + 79);
  });
  x.fillStyle = '#fff'; x.fillRect(0, half - 3, 1080, 6);
  const name = S.settings.biz.name || 'Spring Cleaning';
  x.font = '700 34px system-ui, -apple-system, sans-serif'; const nw = x.measureText(name).width;
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(1080 - nw - 76, 1350 - 98, nw + 48, 66); x.fillStyle = '#fff'; x.fillText(name, 1080 - nw - 52, 1350 - 52);
  return c.toDataURL('image/jpeg', 0.86);
}
/* Safari only opens the share sheet right after a tap, so the files are made ahead of time */
async function preparePost() {
  const n = ++postBuild, j = postJob; postFiles = null;
  const go = $('#postGo'); go.disabled = !postSel.length; go.textContent = postSel.length ? 'Getting photos ready…' : 'Pick a photo';
  if (!postSel.length) return;
  const slug = (j.vehicle || 'car').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  const recs = (await Promise.all(postSel.map(phGet))).filter(Boolean);
  if (n !== postBuild) return;
  const files = recs.map((r, i) => dataToFile(r.data, `spring-cleaning-${slug}-${r.kind}-${i + 1}.jpg`));
  const before = recs.find(r => r.kind !== 'after'), after = [...recs].reverse().find(r => r.kind === 'after');
  if ($('#postCombo').checked && before && after) {
    try { const d = await comboImage(before.data, after.data); if (d) files.unshift(dataToFile(d, `spring-cleaning-${slug}-before-and-after.jpg`)); } catch (e) {}
  }
  if (n !== postBuild) return;
  postFiles = files; go.disabled = false; go.textContent = 'Share ' + plural(files.length, 'photo', 'photos');
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }
async function postShare() {
  if (!postFiles) return;
  const text = $('#postText').value.trim(), copied = copyText(text);
  try {
    if (navigator.canShare && navigator.canShare({ files: postFiles })) { await navigator.share({ files: postFiles, text }); toast(await copied ? 'Caption copied. Paste it in your post if the app left it out.' : 'Shared.'); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  postFiles.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }, i * 400));
  toast((await copied ? 'Caption copied. ' : '') + 'This browser can\'t share photos, so they were saved instead.');
}
async function postCopy() { toast(await copyText($('#postText').value.trim()) ? 'Caption copied.' : 'Press and hold the caption to copy it.'); }
/* backups and storage */
async function photosForBackup() {
  const keep = usedPhotoIds();
  return (await phAll()).filter(r => keep.has(r.id)).map(({ id, kind, at, data, thumb, w, h }) => ({ id, kind, at, data, thumb, w, h }));
}
async function restorePhotos(list) {
  if (!Array.isArray(list)) return 0;
  let n = 0;
  for (const r of list) {
    if (!r || typeof r.id !== 'string' || typeof r.data !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(r.data)) continue;
    if (await phGet(r.id)) continue;
    try { await phPut({ id: r.id, kind: r.kind === 'after' ? 'after' : 'before', at: typeof r.at === 'string' ? r.at : now(), data: r.data, thumb: typeof r.thumb === 'string' && /^data:image\//.test(r.thumb) ? r.thumb : r.data, w: r.w || 0, h: r.h || 0 }); n++; } catch (e) {}
  }
  return n;
}
async function photoStats() {
  const keep = usedPhotoIds(), all = (await phAll()).filter(r => keep.has(r.id));
  return { n: all.length, mb: Math.round(sum(all, r => (r.data || '').length * 0.75 + (r.thumb || '').length * 0.75) / 1e5) / 10 };
}
async function clearPhotos() { thumbs.clear(); try { await reqP((await phStore('readwrite')).clear()); } catch (e) {} }

/* ---------- 1.11 miles and taxes ----------
   Business miles on each job and for other drives, money put aside for taxes, and a year summary for tax time.
   These are estimates to plan with. The mileage rate and the set-aside percent can be changed on the Money tab. */
const MILE_RATE = { 2024: 0.67, 2025: 0.70, 2026: 0.725 };
let taxYear = null, editingDrive = null, editingTax = null;
const yearOf = d => String(d || '').slice(0, 4);
const thisYear = () => String(new Date().getFullYear());
const mi1 = n => Math.round(n * 10) / 10;
const milesText = n => { const v = mi1(n); return v.toLocaleString('en-US') + (v === 1 ? ' mile' : ' miles'); };
function mileRate(y) {
  const own = Number((S.settings.mileRates || {})[y]);
  if (Number.isFinite(own) && own > 0) return { rate: own, own: true };
  if (MILE_RATE[y]) return { rate: MILE_RATE[y], irs: true };
  const ks = Object.keys(MILE_RATE).sort();
  return { rate: MILE_RATE[ks[ks.length - 1]], guess: true };
}
function milesLog(y) {
  return [
    ...S.jobs.filter(j => j.miles > 0 && (!y || yearOf(j.date) === y)).map(j => ({ date: j.date, miles: j.miles, what: (jobService(j) || 'Job') + (j.client ? ' for ' + j.client : ''), job: j.id, at: j.createdAt || '' })),
    ...S.drives.filter(d => d.miles > 0 && (!y || yearOf(d.date) === y)).map(d => ({ date: d.date, miles: d.miles, what: d.note || 'Business drive', drive: d.id, at: d.createdAt || '' }))
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
}
function taxYears() {
  const ys = new Set([thisYear()]);
  [...S.jobs, ...S.expenses, ...S.drives, ...S.taxSet].forEach(x => { const y = yearOf(x.date); if (/^\d{4}$/.test(y)) ys.add(y); });
  return [...ys].sort().reverse();
}
function taxNumbers(y) {
  const js = S.jobs.filter(j => yearOf(j.date) === y), xs = S.expenses.filter(x => yearOf(x.date) === y);
  const earned = r2(sum(js, total)), tips = r2(sum(js, j => j.tip || 0));
  const gas = r2(sum(xs.filter(x => x.category === 'Gas'), x => x.amount || 0)), other = r2(sum(xs.filter(x => x.category !== 'Gas'), x => x.amount || 0));
  const miles = mi1(sum(milesLog(y), m => m.miles)), mr = mileRate(y), mileOff = r2(miles * mr.rate);
  const profit = r2(Math.max(0, earned - other - mileOff)), pct = S.settings.taxPct ?? 25;
  const put = r2(sum(S.taxSet.filter(t => yearOf(t.date) === y), t => t.amount || 0));
  return { js, earned, tips, gas, other, miles, mr, mileOff, profit, pct, aim: r2(profit * pct / 100), put, noMiles: js.filter(j => !(j.miles > 0)).length };
}
function nextTaxDate() {
  const t = today(), y = new Date().getFullYear();
  return [[y, 1], [y, 4], [y, 6], [y, 9], [y + 1, 1]].map(([a, m]) => ymd(new Date(a, m - 1, 15))).find(d => d >= t);
}
const cents = v => (Math.round(v * 1000) / 10) + '¢';
function renderTaxBlock() {
  const el = $('#taxBlock'); if (!el) return;
  const ys = taxYears(); if (!taxYear || !ys.includes(taxYear)) taxYear = ys[0];
  const n = taxNumbers(taxYear), pct = n.aim ? Math.min(100, n.put / n.aim * 100) : 0, cur = taxYear === thisYear();
  const rateLine = n.mr.own ? `You set ${cents(n.mr.rate)} a mile for ${taxYear}.` : n.mr.irs ? `${cents(n.mr.rate)} a mile is the IRS business rate for ${taxYear}.` : `This uses ${cents(n.mr.rate)} a mile until you enter the IRS rate for ${taxYear}.`;
  let aimLine;
  if (!n.earned) aimLine = cur ? 'Log jobs and this shows how much to put away for taxes.' : 'No jobs logged in ' + taxYear + '.';
  else if (!n.aim) aimLine = 'Your expenses and miles cover what you earned, so there is nothing to put away yet.';
  else if (n.put >= n.aim) aimLine = `You've put away enough to cover ${n.pct}% of ${cur ? 'this year\'s' : taxYear + '\'s'} profit.`;
  else aimLine = `Put away about ${money(n.aim - n.put)} more to cover ${n.pct}% of the profit.`;
  const log = milesLog(taxYear), nd = cur && nextTaxDate();
  const ts = S.taxSet.filter(t => yearOf(t.date) === taxYear).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  el.innerHTML = `<div class="save-top"><h3 style="margin:0">Miles and taxes</h3>${ys.length > 1 ? `<div class="chips yearchips">${ys.map(y => `<button type="button" class="chip${y === taxYear ? ' on' : ''}" data-act="taxYear" data-y="${y}">${y}</button>`).join('')}</div>` : `<strong>${taxYear}</strong>`}</div>
    <div class="kv" style="margin-top:10px"><div><small>Earned, tips included</small><b>${money(n.earned)}</b></div><div><small>Expenses, not gas</small><b>${money(n.other)}</b></div>
    <div><small>Business miles</small><b>${mi1(n.miles).toLocaleString('en-US')}</b></div><div><small>Mileage write-off</small><b>${money(n.mileOff)}</b></div>
    <div class="keep"><small>Profit to plan taxes on</small><b>${money(n.profit)}</b></div><div><small>Put away for taxes</small><b>${money(n.put)}</b></div></div>
    <div class="save-top" style="margin-top:12px"><span class="muted small">Set aside ${n.pct}% of profit</span><strong class="small">${money(n.put)} of ${money(n.aim)}</strong></div>
    <div class="progress tax" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <p class="muted small" style="margin:6px 0 0">${esc(aimLine)}</p>
    ${n.noMiles ? `<p class="muted small" style="margin:6px 0 0">${plural(n.noMiles, 'job', 'jobs')} in ${taxYear} ${n.noMiles === 1 ? 'has' : 'have'} no miles yet. Open a job to add its miles.</p>` : ''}
    ${nd ? `<p class="muted small" style="margin:6px 0 0">Estimated tax payments are usually due around Jan 15, Apr 15, Jun 15 and Sep 15. The next one is around ${esc(shortDate(nd))}.</p>` : ''}
    <div class="btnrow"><button data-act="newTax">Put money aside for taxes</button><button class="ghost" data-act="newDrive">Log a drive</button></div>
    ${ts.length ? `<div class="list" style="margin-top:10px">${ts.slice(0, 4).map(taxRow).join('')}</div>` : ''}
    <div class="taxset"><label class="field tight"><span>Mileage rate for ${taxYear} (¢)</span><input id="mileRateIn" type="number" inputmode="decimal" min="0" step="0.5" value="${Math.round(n.mr.rate * 1000) / 10}"></label>
      <label class="field tight"><span>Set aside (% of profit)</span><input id="taxPctIn" type="number" inputmode="numeric" min="0" max="60" step="1" value="${n.pct}"></label></div>
    <p class="muted small" style="margin:4px 0 0">${esc(rateLine)}</p>
    ${log.length ? `<h3 class="sp">Mileage log</h3><div class="list">${log.slice(0, 8).map(m => `<button class="job" ${m.job ? `data-job="${esc(m.job)}"` : `data-drive="${esc(m.drive)}"`}><b>${esc(m.what)}</b><span class="amt">${esc(milesText(m.miles))}</span><span class="sub">${esc(shortDate(m.date))}</span></button>`).join('')}</div>${log.length > 8 ? `<p class="muted small" style="margin:6px 0 0">${log.length - 8} more in the mileage log file.</p>` : ''}` : `<div class="empty" style="margin-top:12px">No miles in ${taxYear} yet. Add miles on each job, and log supply runs with Log a drive.</div>`}
    <div class="btnrow"><button class="ghost" data-act="exportMilesCsv">Mileage log file</button><button class="ghost" data-act="exportTaxCsv">${taxYear} summary file</button></div>
    <p class="muted small" style="margin:8px 0 0">Gas isn't counted as an expense here, because the mileage rate already covers gas. These numbers are estimates to plan with, not tax advice. A tax preparer can tell you what you actually owe.</p>`;
}
function setTaxInputs(e) {
  if (e.target.id === 'mileRateIn') {
    const v = num(e.target.value), rate = Math.round(v * 10) / 1000; S.settings.mileRates ||= {};
    if (v > 0 && rate !== MILE_RATE[taxYear]) S.settings.mileRates[taxYear] = rate; else delete S.settings.mileRates[taxYear];
  } else if (e.target.id === 'taxPctIn') {
    const v = parseInt(e.target.value, 10); S.settings.taxPct = Number.isFinite(v) && v >= 0 ? Math.min(v, 60) : 25;
  } else return;
  persist(); renderTaxBlock();
}

/* other business drives: supply runs, driving out to quote a car */
function openDrive(d) {
  editingDrive = d || null;
  const f = $('#driveForm').elements;
  f.date.value = d ? d.date : today(); f.miles.value = d ? d.miles : ''; f.note.value = d ? d.note || '' : '';
  $('#driveTitle').textContent = d ? 'Edit drive' : 'Log a drive';
  $('#delDrive').hidden = !d;
  openSheet('#driveSheet');
}
function saveDrive(e) {
  e.preventDefault();
  const f = $('#driveForm').elements, m = mi1(num(f.miles.value));
  if (!(m > 0)) { f.miles.focus(); return; }
  const old = editingDrive;
  const d = { id: old ? old.id : uid(), createdAt: old ? old.createdAt : now(), updatedAt: now(), date: f.date.value || today(), miles: m, note: f.note.value.trim() };
  if (old) S.drives[S.drives.findIndex(x => x.id === d.id)] = d; else S.drives.push(d);
  persist(); closeSheet(); render(); toast(old ? 'Drive updated' : 'Logged ' + milesText(m));
}
function deleteDrive() {
  const d = editingDrive; if (!d) return;
  S.drives = S.drives.filter(x => x.id !== d.id); persist(); closeSheet(); render();
  toast('Drive deleted', 'Undo', () => { S.drives.push(d); persist(); render(); });
}

/* money put away for taxes, kept apart from the savings goal */
function openTax(t) {
  editingTax = t || null;
  const f = $('#taxForm').elements;
  f.date.value = t ? t.date : today(); f.amount.value = t ? t.amount : ''; f.note.value = t ? t.note || '' : '';
  if (!t) { const n = taxNumbers(thisYear()); f.amount.placeholder = n.aim > n.put ? String(r2(n.aim - n.put)) : '0'; }
  $('#delTax').hidden = !t;
  openSheet('#taxSheet');
}
function saveTax(e) {
  e.preventDefault();
  const f = $('#taxForm').elements, amt = num(f.amount.value);
  if (!amt) { f.amount.focus(); return; }
  const old = editingTax;
  const t = { id: old ? old.id : uid(), createdAt: old ? old.createdAt : now(), updatedAt: now(), date: f.date.value || today(), amount: amt, note: f.note.value.trim() };
  if (old) S.taxSet[S.taxSet.findIndex(x => x.id === t.id)] = t; else S.taxSet.push(t);
  persist(); closeSheet(); render(); toast(old ? 'Updated' : 'Put away ' + money(amt) + ' for taxes');
}
function deleteTax() {
  const t = editingTax; if (!t) return;
  S.taxSet = S.taxSet.filter(x => x.id !== t.id); persist(); closeSheet(); render();
  toast('Entry deleted', 'Undo', () => { S.taxSet.push(t); persist(); render(); });
}
function taxRow(t) {
  return `<button class="job" data-taxset="${esc(t.id)}"><b>${esc(t.note || 'For taxes')}</b><span class="amt">${money(t.amount || 0)}</span><span class="sub">${esc(shortDate(t.date))}</span></button>`;
}

/* new job: guess the miles from this client's last job */
function jobMilesGuess() {
  if (editingJob) return;
  const f = F(); if (f.miles.value && !form.milesGuess) return;
  const c = clientByName(f.client.value), last = c && sortedJobs().find(j => j.clientId === c.id && j.miles > 0);
  f.miles.value = last ? last.miles : ''; form.milesGuess = !!last;
}
function wrapMiles() {
  const j = wrapJob && S.jobs.find(x => x.id === wrapJob.id), inp = $('#wrapMilesIn'); if (!j || !inp) return;
  const m = mi1(num(inp.value)); if (!(m > 0)) { inp.focus(); return; }
  j.miles = m; j.updatedAt = now(); persist(); renderWrap(); render(); toast('Added ' + milesText(m) + ' to this job');
}

/* files for tax time */
function csvOut(name, head, rows) {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  giveFile(name, [head, ...rows].map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
function exportMilesCsv() {
  const y = taxYear || thisYear(), rows = milesLog(y).reverse().map(m => [m.date, m.miles, m.what]), r = mileRate(y);
  csvOut('home-base-miles-' + y + '.csv', ['Date', 'Miles', 'What for'], [...rows, [], ['Total', mi1(sum(rows, x => x[1])), ''], ['Rate per mile', r.rate, r.irs ? 'IRS business rate' : 'Rate you entered'], ['Mileage write-off', r2(mi1(sum(rows, x => x[1])) * r.rate), '']]);
}
function exportTaxCsv() {
  const y = taxYear || thisYear(), n = taxNumbers(y), cats = ['Supplies', 'Equipment', 'Fees', 'Other'];
  const head = ['Month', 'Earned', 'Tips', ...cats, 'Gas (the mileage rate covers this)', 'Miles'];
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    const k = y + '-' + String(m).padStart(2, '0'), js = S.jobs.filter(j => monthKey(j.date) === k), xs = S.expenses.filter(x => monthKey(x.date) === k);
    const xc = c => r2(sum(xs.filter(x => (EXP_CATS.includes(x.category) ? x.category : 'Other') === c), x => x.amount || 0));
    rows.push([new Date(+y, m - 1, 1).toLocaleDateString('en-US', { month: 'long' }), r2(sum(js, total)), r2(sum(js, j => j.tip || 0)), ...cats.map(xc), xc('Gas'), mi1(sum(milesLog(y).filter(x => monthKey(x.date) === k), x => x.miles))]);
  }
  const col = i => r2(sum(rows, r => r[i]));
  rows.push(['Total', ...head.slice(1).map((_, i) => i === head.length - 2 ? mi1(sum(rows, r => r[i + 1])) : col(i + 1))], []);
  rows.push(['Rate per mile', n.mr.rate], ['Mileage write-off', n.mileOff], ['Profit estimate (earned minus expenses other than gas, minus the mileage write-off)', n.profit], ['Put away for taxes', n.put]);
  csvOut('home-base-taxes-' + y + '.csv', head, rows);
}

/* ---------- 1.10 finish a job ----------
   A job timer you start when you pull up, and one screen after you save the job:
   what it paid per hour, when they should come back, and a review text to send. */
const tmr = () => S.timer && S.timer.startedAt ? S.timer : null;
function timerMs(t = tmr()) {
  if (!t) return 0;
  const end = t.pausedAt ? Date.parse(t.pausedAt) : Date.now();
  return Math.max(0, end - Date.parse(t.startedAt) - (t.pausedMs || 0));
}
const clock = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const jobMins = j => { const m = Number(j && j.minutes); return Number.isFinite(m) && m > 0 ? Math.round(m) : 0; };
const hrsText = m => { const h = Math.floor(m / 60), r = m % 60; return h ? h + 'h' + (r ? ' ' + r + 'm' : '') : r + 'm'; };
const perHour = (amt, m) => m ? Math.round(amt / (m / 60)) : 0;
function todaysNext() { const t = today(); return activeBookings().filter(b => b.date === t).sort(byWhen)[0] || null; }
function startTimer(b) {
  if (tmr()) { toast('A job timer is already running.'); return; }
  S.timer = { startedAt: now(), pausedMs: 0, pausedAt: null, bookingId: b ? b.id : '', client: b ? b.client || '' : '' };
  persist(); if (openEl) closeSheet(); if (view !== 'home') location.hash = '#home'; else render();
  toast('Timer started' + (b && b.client ? ' for ' + firstName(b.client) : '') + '. Tap Finish when the car is done.');
}
function pauseTimer() {
  const t = tmr(); if (!t) return;
  if (t.pausedAt) { t.pausedMs = (t.pausedMs || 0) + Math.max(0, Date.now() - Date.parse(t.pausedAt)); t.pausedAt = null; }
  else t.pausedAt = now();
  persist(); renderTimer();
}
async function stopTimer() {
  const np = tmr() ? (S.timer.photos || []).length : 0;
  if (!tmr() || !await confirmBox('Stop the timer without logging a job?' + (np ? ' Its ' + plural(np, 'photo goes', 'photos go') + ' too.' : ''), 'Stop')) return;
  S.timer = null; persist(); renderTimer(); renderShortcuts();
}
function setJobTime(m) { const f = F(); f.hrs.value = m ? Math.floor(m / 60) : ''; f.mins.value = m ? m % 60 : ''; }
function finishTimer() {
  const t = tmr(); if (!t) return;
  const m = Math.max(1, Math.round(timerMs(t) / 60000));
  const b = t.bookingId && bookingById(t.bookingId);
  if (b && b.status === 'booked') { openBooking(b); bookingDone(); }
  else { if (openEl) closeSheet(); openJob(); if (t.client) { F().client.value = t.client; refreshCars(); jobMilesGuess(); } }
  setJobTime(m); form.fromTimer = true;
  if ((t.photos || []).length) { form.photos = [...form.photos, ...t.photos.filter(p => !form.photos.some(x => x.id === p.id))]; renderFormPhotos(); }
}
function renderTimer() {
  const bar = $('#timerBar'); if (!bar) return;
  const t = tmr();
  clearInterval(renderTimer._i);
  if (!t) {
    const b = todaysNext();
    bar.className = 'timerbar idle';
    bar.innerHTML = `<button type="button" class="timerstart" data-act="startTimer"${b ? ` data-bid="${esc(b.id)}"` : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/></svg>${b ? 'Start ' + esc(firstName(b.client)) + '\'s job' : 'Start a job timer'}</button>`;
    return;
  }
  const who = t.client ? firstName(t.client) : '';
  bar.className = 'timerbar on' + (t.pausedAt ? ' paused' : '');
  bar.innerHTML = `<div class="tleft"><small>${t.pausedAt ? 'Paused' : 'On the job'}${who ? ' · ' + esc(who) : ''}</small><b id="tClock">${clock(timerMs(t))}</b></div>
    <button type="button" class="tbtn cam" data-act="phAdd" data-phfor="timer" data-phkind="before" aria-label="Take a before photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>${(t.photos || []).length ? `<i>${t.photos.length}</i>` : ''}</button><button type="button" class="tbtn cam" data-act="pickupOpen" aria-label="Pickup check"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg></button><button type="button" class="tbtn" data-act="pauseTimer">${t.pausedAt ? 'Resume' : 'Pause'}</button><button type="button" class="tbtn fin" data-act="finishTimer">Finish</button>
    <button type="button" class="tstop" data-act="stopTimer" aria-label="Stop the timer without logging">✕</button>`;
  if (!t.pausedAt) renderTimer._i = setInterval(() => { const el = $('#tClock'); if (!el || !tmr()) { clearInterval(renderTimer._i); return; } el.textContent = clock(timerMs()); }, 1000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S && view === 'home') renderTimer(); });

/* the screen after a new job is saved */
let wrapJob = null;
function reviewText(c) {
  const link = safeUrl(S.settings.biz.review);
  return (S.settings.biz.reviewText || BIZ_DEFAULT.reviewText).replace(/\{first\}/g, firstName(c ? c.name : '')).replace(/\{business\}/g, S.settings.biz.name || 'us').replace(/\{review\}/g, link ? ': ' + link : '');
}
function serviceRate(serviceId, skipId) {
  const js = S.jobs.filter(j => j.serviceId === serviceId && jobMins(j) && j.id !== skipId);
  if (js.length < 2) return null;
  return { n: js.length, rate: perHour(sum(js, total), sum(js, jobMins)), mins: Math.round(sum(js, jobMins) / js.length) };
}
function openWrap(j) { wrapJob = j; renderWrap(); openSheet('#wrapSheet'); }
function renderWrap() {
  const j = wrapJob && S.jobs.find(x => x.id === wrapJob.id); if (!j) return;
  const c = clientById(j.clientId), m = jobMins(j), first = c ? firstName(c.name) : 'them';
  const sr = m && serviceRate(j.serviceId, j.id), rate = perHour(total(j), m);
  $('#wrapTop').innerHTML = `<div class="wrapsum"><small>${esc(j.client || 'Job')}${j.vehicle ? ' · ' + esc(j.vehicle) : ''}</small><strong>${money(total(j))}</strong><span>${j.tip ? 'Includes a ' + money(j.tip) + ' tip' : 'Paid'}${j.method ? ' · ' + esc(j.method) : ''}</span></div>
    <div class="kv wrapkv"><div><small>Time</small><b>${m ? hrsText(m) : 'Not timed'}</b></div><div><small>Per hour</small><b>${m ? money(rate) : '–'}</b></div></div>` +
    (m ? `<p class="muted small" style="margin:8px 2px 0">${sr ? `Your last ${sr.n} ${esc(jobService(j))} jobs averaged ${money(sr.rate)} an hour over ${hrsText(sr.mins)}. ` : ''}Gas and supplies come out of this. Money shows what you kept per hour after expenses.</p>`
      : `<p class="muted small" style="margin:8px 2px 0">Start the job timer on Home next time, or add the time to this job, to see what it paid per hour.</p>`) +
    (j.miles > 0 ? `<p class="muted small" style="margin:8px 2px 0">${esc(milesText(j.miles))} driven, a ${money(r2(j.miles * mileRate(yearOf(j.date)).rate))} write-off at the mileage rate.</p>`
      : `<div class="wrapmiles"><input id="wrapMilesIn" type="number" inputmode="decimal" min="0" step="0.1" placeholder="Miles for this job" aria-label="Miles for this job"><button type="button" class="ghost sm" data-act="wrapMiles">Add miles</button></div>`);
  let next = '';
  if (c) {
    const st = clientStats(c), booked = st.booked;
    next = `<h3 class="sp">When should ${esc(first)} come back?</h3><div class="chips">` +
      Object.entries(PLANS).map(([k, n]) => `<button type="button" class="chip${c.plan === k ? ' on' : ''}" data-act="wrapPlan" data-plan="${k}">${esc(n)}</button>`).join('') +
      `<button type="button" class="chip${!c.plan ? ' on' : ''}" data-act="wrapPlan" data-plan="">No plan</button></div>` +
      (booked ? `<p class="muted small" style="margin:8px 2px 0">Already booked for ${esc(dayLabel(booked.date))}.</p>`
        : c.plan && st.next ? `<p class="muted small" style="margin:8px 2px 0">Due around ${esc(shortDate(st.next))}. Home reminds you ${S.settings.remindDays ?? 3} days before.</p><div class="btnrow"><button type="button" class="ghost" data-act="wrapBook">Book ${esc(shortDate(st.next))} now</button></div>`
          : `<p class="muted small" style="margin:8px 2px 0">Pick how often, and Home reminds you when ${esc(first)} is due.</p>`);
  }
  $('#wrapNext').innerHTML = next;
  const txt = reviewText(c), hasLink = !!safeUrl(S.settings.biz.review);
  $('#wrapAsk').innerHTML = `<h3 class="sp">Ask for a review</h3><p class="wraptext">${esc(txt)}</p>` +
    `<div class="btnrow">${c && c.phone ? `<a class="btnlink" href="${esc(smsTo(c.phone, txt))}">Text ${esc(first)}</a>` : ''}<button type="button" class="ghost" data-act="wrapCopy">Copy the text</button></div>` +
    (c && !c.phone ? `<p class="muted small" style="margin:6px 2px 0">No phone saved for ${esc(first)}, so copy it into your own message.</p>` : '') +
    (hasLink ? '' : `<p class="muted small" style="margin:6px 2px 0">Add your review link under More and it goes in this text.</p>`) +
    `<p class="muted small" style="margin:6px 2px 0">Nothing sends by itself. Text opens Messages for you to send.</p>`;
  const inv = S.docs.find(d => d.jobId === j.id && d.kind === 'invoice');
  renderWrapPhotos(); renderWrapShelf();
  $('#wrapMore').innerHTML = `<button type="button" class="ghost" data-act="wrapInvoice">${inv ? 'Open its invoice' : 'Make a receipt'}</button><button type="button" class="ghost" data-act="wrapEdit">Edit the job</button>`;
}
function wrapPlan(p) {
  const j = wrapJob, c = j && clientById(j.clientId); if (!c) return;
  c.plan = PLANS[p] ? p : ''; c.updatedAt = now(); if (c.skipUntil) delete c.skipUntil;
  persist(); renderWrap();
}
function wrapBook() {
  const j = wrapJob, c = j && clientById(j.clientId); if (!c) return;
  const st = clientStats(c); closeSheet(); openBooking(null, { client: c });
  if (st.next) BF().date.value = st.next < today() ? today() : st.next;
  const f = BF(); if (j.vehicle && f.vehicle && !f.vehicle.value) f.vehicle.value = j.vehicle;
  if (j.serviceId && S.settings.services.some(s => s.id === j.serviceId)) { f.service.value = j.serviceId; bform.size = j.size || bform.size; refreshBookSheet(); }
}
async function wrapCopy() {
  const c = wrapJob && clientById(wrapJob.clientId), txt = reviewText(c);
  try { await navigator.clipboard.writeText(txt); toast('Copied. Paste it into your message.'); }
  catch (e) { toast('Your phone didn\'t allow copying here. Press and hold the text to copy it.'); }
}

/* Money: what each service pays per hour */
function renderHourBlock() {
  const el = $('#hourBlock'); if (!el) return;
  const timed = S.jobs.filter(jobMins);
  if (!timed.length) { el.innerHTML = `<h3>What each service pays per hour</h3><p class="muted" style="margin:0">Start the job timer on Home when you pull up, and this shows what each service really pays per hour.</p>`; return; }
  const by = {}; timed.forEach(j => { const k = j.serviceId || jobService(j); (by[k] ||= { name: jobService(j), js: [] }).js.push(j); });
  const rows = Object.values(by).map(g => ({ name: g.name, n: g.js.length, rate: perHour(sum(g.js, total), sum(g.js, jobMins)), mins: Math.round(sum(g.js, jobMins) / g.js.length) })).sort((a, b) => b.rate - a.rate);
  const [a, b] = monthRange(), mj = jobsBetween(a, b), mt = mj.filter(jobMins);
  let month = '';
  if (mj.length && mt.length === mj.length) {
    const hrs = sum(mt, jobMins), kept = keptBetween(a, b);
    month = `<p class="muted small" style="margin:10px 0 0">This month you worked ${hrsText(hrs)} on jobs and kept ${moneyS(kept)} after expenses, about <b>${moneyS(perHour(kept, hrs))} an hour</b>.</p>`;
  } else if (mt.length) month = `<p class="muted small" style="margin:10px 0 0">${mt.length} of this month's ${mj.length} jobs have a time. Add the rest to see what you kept per hour after expenses.</p>`;
  el.innerHTML = `<h3>What each service pays per hour</h3><div class="ratelist">${rows.map(r => `<div class="raterow"><b>${esc(r.name)}</b><span class="muted small">${r.n} ${r.n === 1 ? 'job' : 'jobs'} · about ${hrsText(r.mins)}</span><strong>${money(r.rate)}<small>/hr</small></strong></div>`).join('')}</div><p class="muted small" style="margin:8px 0 0">Before gas and supplies. Tips count.</p>${month}`;
}

/* ---------- 1.9 home shortcuts ----------
   Tiles under the green card on Home that jump to a tab or open a form. You pick which ones show, and their order. */
const SC_MAX = 6, SC_DEFAULT = ['savings', 'shopping', 'upcoming', 'quote'];
const IC = {
  coins: '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 10v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4M5 14v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4"/>',
  plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  cart: '<path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H6.2"/><circle cx="9.5" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  calplus: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/>',
  paste: '<path d="M9 3.5h6v3H9z"/><path d="M15 5h3v15H6V5h3M9 12h6M9 16h4"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  doc: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  addp: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M18.5 7v6M15.5 10h6"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.6c2 .6 3.2 2.4 3.5 5.4"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  bars: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  tax: '<circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/><path d="M18.5 5.5l-13 13"/>',
  road: '<path d="M8.5 3L4 21M15.5 3L20 21M12 4v3M12 10.5v3M12 17v3"/>',
  car: '<path d="M5 17H3v-4l2.2-5.2A1.5 1.5 0 0 1 6.6 7h10.8a1.5 1.5 0 0 1 1.4.8L21 13v4h-2M3 13h18M9.5 17h5"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>'
};
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const nextBooking = () => activeBookings().filter(b => b.date >= today()).sort(byWhen)[0] || null;
const SC = {
  savings: { n: 'Savings', i: 'coins', sub: () => { const g = S.settings.goal || 0, got = savedInMonth(ymd(new Date()).slice(0, 7)); return g ? money(got) + ' of ' + money(g) : money(got) + ' this month'; }, go: () => goView('money', '#savingsBlock') },
  timer: { n: 'Job timer', i: 'clock', sub: () => { const t = tmr(); return t ? (t.pausedAt ? 'Paused' : 'Running') + (t.client ? ' · ' + firstName(t.client) : '') : 'Start one when you pull up'; }, go: () => { if (tmr()) goView('home'); else startTimer(todaysNext()); } },
  taxes: { n: 'Taxes', i: 'tax', sub: () => { const n = taxNumbers(thisYear()); return n.aim ? money(n.put) + ' of ' + money(n.aim) + ' put away' : 'Miles and tax money'; }, go: () => { taxYear = thisYear(); goView('money', '#taxBlock'); } },
  miles: { n: 'Log a drive', i: 'road', sub: () => { const m = sum(milesLog(thisYear()), x => x.miles); return m ? milesText(m) + ' this year' : 'Supply runs and quotes'; }, go: () => openDrive() },
  setAside: { n: 'Set money aside', i: 'plus', sub: () => 'Add to savings', go: () => openSaving() },
  post: { n: 'Post to social', i: 'share', sub: () => { const j = latestPhotoJob(); return j ? (j.vehicle || 'Latest job') + ' photos' : 'Add job photos first'; }, go: () => openPost() },
  shopping: { n: 'Shopping list', i: 'cart', sub: () => { const n = toGet().length; return n ? n + ' to get' : 'Nothing to get'; }, go: () => openStock('get') },
  stock: { n: 'Stock', i: 'box', sub: () => { if (!S.supplies.length) return 'Set it up'; const low = S.supplies.filter(isLow).length; return low ? low + ' running low' : plural(S.supplies.filter(s => s.own).length, 'thing', 'things') + ' on hand'; }, go: () => openStock('have') },
  upcoming: { n: 'Coming up', i: 'cal', sub: () => { const b = nextBooking(); return b ? 'Next: ' + dayLabel(b.date) : 'Nothing booked'; }, go: () => { jobKind = 'up'; goView('jobs'); } },
  paste: { n: 'Paste bookings', i: 'paste', sub: () => 'From your booking desk', go: () => openPaste() },
  booking: { n: 'Add a booking', i: 'calplus', sub: () => 'Put a job on the schedule', go: () => openBooking() },
  desk: { n: 'Booking desk', i: 'out', sub: () => safeUrl(S.settings.biz.desk) ? 'Opens your booking site' : 'Add it under More', go: () => goView('more', '[data-biz="desk"]') },
  checklist: { n: 'Car checklist', i: 'car', sub: () => { const b = nextBooking(); return b ? 'For ' + (b.client || 'the next booking') : 'Book a job first'; }, go: () => { const b = nextBooking(); if (b) openCheck({ booking: b }); else { toast('Add a booking first. The checklist opens from it.'); jobKind = 'up'; goView('jobs'); } } },
  quote: { n: 'New quote', i: 'doc', sub: () => 'Price out a job', go: () => openDoc(null, { kind: 'quote' }) },
  invoice: { n: 'New invoice', i: 'doc', sub: () => 'Bill a client', go: () => openDoc(null, { kind: 'invoice' }) },
  unpaid: { n: 'Unpaid invoices', i: 'clock', sub: () => { const u = unpaid(); return u.length ? u.length + ' unpaid' : 'All paid up'; }, go: () => { docKind = 'invoice'; goView('docs'); } },
  client: { n: 'Add a client', i: 'addp', sub: () => 'Name, phone, cars', go: () => openClient() },
  clients: { n: 'Clients', i: 'people', sub: () => { const d = dueClients().length; return d ? d + ' due for a visit' : plural(S.clients.length, 'client', 'clients'); }, go: () => goView('clients') },
  expense: { n: 'Add an expense', i: 'receipt', sub: () => 'Gas, supplies, gear', go: () => openExpense() },
  money: { n: 'Earnings', i: 'bars', sub: () => 'Weeks and months', go: () => goView('money') },
  jobs: { n: 'Jobs', i: 'doc', sub: () => plural(S.jobs.length, 'job', 'jobs') + ' logged', go: () => { jobKind = 'done'; goView('jobs'); } },
  docs: { n: 'Invoices and quotes', i: 'doc', sub: () => plural(S.docs.length, 'document', 'documents'), go: () => goView('docs') },
  build: { n: 'Build list', i: 'box', sub: () => { const i = LEVELS.findIndex(l => levelDone(l) < l.items.length); return i < 0 ? 'Every level done' : LEVELS[i].name; }, go: () => openStock('up') },
  settings: { n: 'Business details', i: 'gear', sub: () => 'Prices, social, reminders', go: () => goView('more') },
  restore: { n: 'Restore a backup', i: 'save', sub: () => 'From a backup file', go: () => goView('more', '#importFile') },
  backup: { n: 'Save a backup', i: 'save', sub: () => { const d = S.settings.lastBackup ? Math.floor((Date.now() - new Date(S.settings.lastBackup)) / 864e5) : null; return d === null ? 'Not saved yet' : d === 0 ? 'Saved today' : 'Last one ' + plural(d, 'day', 'days') + ' ago'; }, go: () => exportJson() }
};
const SC_ORDER = Object.keys(SC);
function cleanShortcuts(a) { return Array.isArray(a) ? [...new Set(a.filter(k => typeof k === 'string' && SC[k]))].slice(0, SC_MAX) : SC_DEFAULT.slice(); }
const myShortcuts = () => (S.settings.shortcuts = cleanShortcuts(S.settings.shortcuts));
const scIcon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[SC[k].i]}</svg>`;
let pendingSel = null;
function goView(v, sel) {
  if (openEl) closeSheet();
  pendingSel = sel || null;
  if (view === v) { render(); window.scrollTo(0, 0); jumpTo(); } else location.hash = '#' + v;
}
function jumpTo() {
  const sel = pendingSel; pendingSel = null; if (!sel) return;
  const el = $(sel); if (!el) return;
  const top = el.getBoundingClientRect().top + (window.scrollY || 0) - 84;
  window.scrollTo({ top: Math.max(0, top), behavior: moving() ? 'smooth' : 'auto' });
  const card = el.closest('.card') || el;
  card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1600);
}

/* ---------- 1.14 Home as the hub ----------
   The bottom bar is Home, Jobs and Find. Every tool lives on Home in a group, and Find searches tools, clients and jobs.
   Pages opened from Home show a "‹ Home" button at the top. */
const HUB = [
  ['Work', ['jobs', 'upcoming', 'timer', 'checklist', 'booking', 'paste', 'desk']],
  ['Clients and billing', ['clients', 'client', 'quote', 'invoice', 'unpaid', 'docs']],
  ['Money', ['money', 'savings', 'setAside', 'expense', 'miles', 'taxes']],
  ['Supplies', ['stock', 'shopping', 'build']],
  ['Share', ['post']],
  ['Settings', ['settings', 'backup', 'restore']]
];
const hubGroupOf = k => (HUB.find(([, l]) => l.includes(k)) || ['Other'])[0];
function hubTile(k, i) {
  const s = SC[k], desk = k === 'desk' && safeUrl(S.settings.biz.desk);
  const inner = `${scIcon(k)}<b>${esc(s.n)}</b><span>${esc(s.sub())}</span>`;
  const cls = 'hubt' + (myShortcuts().includes(k) ? ' pin' : '');
  return desk ? `<a class="${cls}" style="--i:${i}" href="${esc(desk)}" target="_blank" rel="noopener" data-pin="${k}">${inner}</a>` : `<button type="button" class="${cls}" style="--i:${i}" data-sc="${k}">${inner}</button>`;
}
function renderHub() {
  const el = $('#hub'); if (!el) return;
  const shut = S.settings.hubShut || [];
  let i = 0;
  const h = HUB.map(([g, keys]) => { const open = !shut.includes(g);
    return `<section class="hubg${open ? '' : ' shut'}"><button type="button" class="hubh" data-act="hubToggle" data-g="${esc(g)}" aria-expanded="${open}"><h2>${esc(g)}</h2><span class="muted small">${keys.length}</span><i aria-hidden="true">›</i></button>` +
      (open ? `<div class="hubgrid">${keys.map(k => hubTile(k, i++)).join('')}</div>` : '') + `</section>`; }).join('');
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
function hubToggle(g) {
  const shut = new Set(S.settings.hubShut || []); shut.has(g) ? shut.delete(g) : shut.add(g);
  S.settings.hubShut = [...shut]; persist(); renderHub();
}
/* Find: tools first, then clients, then a jobs search */
const findNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const FIND_ALSO = { jobs: 'history done list', upcoming: 'bookings schedule calendar', checklist: 'car parts dirt', paste: 'booking desk import', docs: 'invoices quotes list', unpaid: 'owed money', money: 'earnings income weeks months report', savings: 'goal move', setAside: 'savings', expense: 'gas receipt cost', miles: 'mileage drive', taxes: 'tax irs set aside', stock: 'supplies inventory chemicals', shopping: 'buy list to get running low basket', build: 'starter kit upgrades boss products', post: 'instagram facebook tiktok social photos share', settings: 'more business details prices services social review reminder', backup: 'save export', restore: 'import backup file', timer: 'clock start stop', client: 'new customer', clients: 'customers people' };
function openFind() { $('#findQ').value = ''; renderFind(); openSheet('#findSheet'); setTimeout(() => { try { $('#findQ').focus(); } catch (e) {} }, 60); }
function renderFind() {
  const q = findNorm($('#findQ').value.trim());
  const tools = SC_ORDER.filter(k => !q || findNorm(SC[k].n + ' ' + hubGroupOf(k) + ' ' + (FIND_ALSO[k] || '')).includes(q));
  const row = (k) => { const s = SC[k], desk = k === 'desk' && safeUrl(S.settings.biz.desk), inner = `${scIcon(k)}<b>${esc(s.n)}</b><span class="muted small">${esc(hubGroupOf(k))} · ${esc(s.sub())}</span>`;
    return desk ? `<a class="findrow" href="${esc(desk)}" target="_blank" rel="noopener">${inner}</a>` : `<button type="button" class="findrow" data-sc="${k}">${inner}</button>`; };
  let h = tools.length ? `<h3 class="sp">Tools</h3>` + tools.map(row).join('') : '';
  if (q) {
    const cl = S.clients.filter(c => findNorm([c.name, c.phone, ...(c.vehicles || []).map(v => v.desc)].join(' ')).includes(q)).slice(0, 8);
    if (cl.length) h += `<h3 class="sp">Clients</h3>` + cl.map(c => `<button type="button" class="findrow" data-client="${esc(c.id)}"><svg viewBox="0 0 24 24" aria-hidden="true">${IC.people}</svg><b>${esc(c.name)}</b><span class="muted small">${esc((c.vehicles || []).map(v => v.desc).join(', ') || c.phone || 'Client')}</span></button>`).join('');
    const nj = S.jobs.filter(j => findNorm([j.client, j.vehicle, j.serviceName, j.notes].join(' ')).includes(q)).length;
    h += `<h3 class="sp">Jobs</h3><button type="button" class="findrow" data-act="findJobs"><svg viewBox="0 0 24 24" aria-hidden="true">${IC.doc}</svg><b>${nj ? 'See ' + plural(nj, 'job', 'jobs') : 'Search jobs'}</b><span class="muted small">for “${esc($('#findQ').value.trim())}”</span></button>`;
  }
  $('#findList').innerHTML = h || '<p class="muted">Nothing matches. Try another word.</p>';
}
function findJobs() {
  const q = $('#findQ').value.trim(); closeSheet(); jobKind = 'done'; goView('jobs');
  setTimeout(() => { $('#search').value = q; renderJobs(); }, 40);
}
function renderShortcuts() {
  const grid = $('#scGrid'); if (!grid) return;
  const list = myShortcuts();
  let h;
  if (!list.length) h = `<button type="button" class="scempty" data-act="editShortcuts">Nothing pinned yet. Hold any tile below to pin it here.</button>`;
  else h = list.map((k, i) => {
    const s = SC[k], desk = k === 'desk' && safeUrl(S.settings.biz.desk);
    const inner = `${scIcon(k)}<span class="t"><b>${esc(s.n)}</b><span>${esc(s.sub())}</span></span>`;
    return desk ? `<a class="sc" style="--i:${i}" href="${esc(desk)}" target="_blank" rel="noopener" data-pin="${k}">${inner}</a>`
      : `<button type="button" class="sc" style="--i:${i}" data-sc="${k}">${inner}</button>`;
  }).join('');
  if (grid._h !== h) { grid.innerHTML = h; grid._h = h; }
  const hint = grid.parentNode.querySelector('.pinhint'); if (hint) hint.hidden = !list.length || !!S.settings.pinHeld;
}
function openShortcuts() { renderScSheet(); openSheet('#scSheet'); }
function renderScSheet() {
  const list = myShortcuts(), full = list.length >= SC_MAX;
  $('#scCount').textContent = list.length ? `${list.length} of ${SC_MAX} picked. They show on Home in this order.` : `Pick up to ${SC_MAX}. They show side by side on Home.`;
  $('#scPicked').innerHTML = list.length ? list.map((k, i) => `<div class="scrow on">${scIcon(k)}<b>${esc(SC[k].n)}</b>` +
    `<button type="button" class="x" data-act="scUp" data-key="${k}" aria-label="Move ${esc(SC[k].n)} up"${i ? '' : ' disabled'}>↑</button>` +
    `<button type="button" class="x" data-act="scDel" data-key="${k}" aria-label="Take ${esc(SC[k].n)} off Home">✕</button></div>`).join('')
    : '<p class="muted small" style="margin:0">None picked yet.</p>';
  const rest = SC_ORDER.filter(k => !list.includes(k));
  $('#scAll').innerHTML = rest.map(k => `<button type="button" class="scrow add" data-act="scAdd" data-key="${k}"${full ? ' disabled' : ''}>${scIcon(k)}<b>${esc(SC[k].n)}</b><span class="muted small">${full ? 'Full' : 'Add'}</span></button>`).join('');
  $('#scFull').hidden = !full;
}
function scChange(fn) {
  const list = myShortcuts().slice(); fn(list);
  S.settings.shortcuts = cleanShortcuts(list); persist(); renderScSheet(); if (view === 'home') { renderShortcuts(); renderHub(); }
}

/* ---------- 1.8 motion and fun ---------- */
function moving() {
  try { return !!(window.requestAnimationFrame && window.matchMedia && matchMedia('(prefers-reduced-motion: no-preference)').matches); } catch (e) { return false; }
}
function countUp(el, v) {
  const from = el._v === undefined ? 0 : el._v; el._v = v;
  if (el._raf) cancelAnimationFrame(el._raf);
  if (!moving() || from === v || document.hidden) { el.textContent = money(v); el.classList.remove('counting'); return; }
  const t0 = performance.now(), d = 800; el.classList.add('counting');
  const step = t => {
    const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
    if (k < 1) { el.textContent = money(Math.round(from + (v - from) * e)); el._raf = requestAnimationFrame(step); }
    else { el.textContent = money(v); el._raf = 0; el.classList.remove('counting'); }
  };
  el._raf = requestAnimationFrame(step);
}
function hello() {
  const n = new Date(), h = n.getHours();
  $('#hHello').textContent = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  $('#hDate').textContent = n.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}
const CONF = ['#f2a37b', '#f7d77a', '#7fd19a', '#2b5a40', '#fff4e6', '#ef8f62'];
const CONF_T = { showroom: ['#8ab4ff', '#2563eb', '#ffffff', '#c7d2fe', '#60a5fa', '#dbe4f0'], garage: ['#c6ff3d', '#e9ff9e', '#ffffff', '#9fd320', '#5a5a62', '#dcff80'] };
function burst(x, y, n = 36, spread = 1) {
  if (!moving()) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  box.style.transform = `translate(${x}px,${y}px)`;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'), a = Math.random() * Math.PI - Math.PI, dist = (90 + Math.random() * 170) * spread;
    p.style.cssText = `--c:${(CONF_T[look.theme] || CONF)[i % CONF.length]};--x:${Math.round(Math.cos(a) * dist)}px;--y:${Math.round(Math.sin(a) * dist * .9 - 40)}px;--r:${Math.round(Math.random() * 900 - 450)}deg;--t:${(1.1 + Math.random() * .6).toFixed(2)}s`;
    if (i % 3 === 0) { p.style.width = '7px'; p.style.height = '7px'; p.style.borderRadius = '50%'; }
    box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 2000);
}
function cheer(big) {
  sfx(big ? 'sparkle' : 'done'); if (!big) shineSweep();
  const w = window.innerWidth || 375, h = window.innerHeight || 700;
  if (big) { burst(w * .25, h * .45, 34); setTimeout(() => burst(w * .75, h * .4, 34), 160); }
  else burst(w / 2, h - 170, 28, .8);
}
/* checklist: cheer once when the last part turns green */
const ckDone = new WeakMap();
function ckWatch(ch, seedOnly) {
  if (!ch) return; const c = checkCounts(ch), all = !!c.all && c.green === c.all;
  if (seedOnly) { if (!ckDone.has(ch)) ckDone.set(ch, all); return; }
  const was = ckDone.get(ch); ckDone.set(ch, all);
  if (all && was === false) cheer(true);
}
/* swipe a sheet down by its header to close it */
function sheetSwipe() {
  let st = null;
  document.addEventListener('touchstart', e => {
    const head = e.target.closest && e.target.closest('.sheet-head'); if (!head || e.touches.length !== 1 || e.target.closest('button,a,input,select,textarea')) return;
    const body = head.closest('.sheet-body'); if (!body || body.scrollTop > 2) return;
    st = { y: e.touches[0].clientY, x: e.touches[0].clientX, body, head, dy: 0, t: Date.now() };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!st) return; const dy = e.touches[0].clientY - st.y, dx = e.touches[0].clientX - st.x;
    if (st.dy === 0 && Math.abs(dx) > Math.abs(dy)) { st = null; return; }
    st.dy = Math.max(0, dy); st.body.classList.add('drag'); st.body.style.transform = `translateY(${st.dy}px)`;
  }, { passive: true });
  const end = () => {
    if (!st) return; const { body, head, dy, t } = st; st = null; body.classList.remove('drag');
    const fast = dy > 50 && dy / Math.max(1, Date.now() - t) > .6;
    if (dy > 110 || fast) {
      const btn = head.querySelector('[data-act="closeSheet"],[data-act="closeCheck"]:not([hidden])');
      body.style.transform = ''; if (btn) btn.click();
    } else { body.classList.add('snap'); body.style.transform = ''; setTimeout(() => body.classList.remove('snap'), 260); }
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
}
let lastTab = '';
function enterView(v) {
  const el = $('#v-' + v); if (!el || lastTab === v) { lastTab = v; return; }
  const a = VIEWS.indexOf(lastTab), b = VIEWS.indexOf(v); lastTab = v;
  if (!moving()) return;
  el.style.setProperty('--dx', a < 0 ? '0px' : (b > a ? '18px' : '-18px'));
  el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('enter'), 1300);
}

/* ---------- events ---------- */
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('#ckSecs details')) return;
  if (d.open) ckOpen.add(d.dataset.sec); else ckOpen.delete(d.dataset.sec);
}, true);
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-sup],[data-stab],[data-lvl],[data-skind],[data-sown],[data-son],[data-part],[data-cv],[data-ckv],[data-ckvi],[data-side],[data-pkg],[data-dirt],[data-act],[data-job],[data-save],[data-exp],[data-ecat],[data-client],[data-car],[data-size],[data-addon-chip],[data-method],[data-p],[data-doc],[data-dk],[data-dsize],[data-dcar],[data-pmethod],[data-booking],[data-jk],[data-bsize],[data-baddon],[data-bcar],[data-sc],[data-drive],[data-taxset],[data-phview]');
  if (!t) return;
  if (t.dataset.sc) { const sc = SC[t.dataset.sc]; if (sc) sc.go(); return; }
  if (t.dataset.sup) { openSupEdit(supById(t.dataset.sup)); return; }
  if (t.dataset.stab) { supTab = t.dataset.stab; renderStock(); return; }
  if (t.dataset.lvl) { buildLvl = +t.dataset.lvl; renderStock(); return; }
  if (t.dataset.skind) { supKind = t.dataset.skind; const f = $('#supForm').elements; if (supKind !== 'chem' && !f.per.value) f.unit.value = 'count'; supChips(); return; }
  if (t.dataset.sown) { supOwn = t.dataset.sown === '1'; supChips(); return; }
  if (t.dataset.son) { const k = t.dataset.son; supOn = supOn.includes(k) ? supOn.filter(x => x !== k) : [...supOn, k]; supChips(); return; }
  if (t.dataset.dirt) { setDirt(t.dataset.dpart, t.dataset.dirt); return; }
  if (t.hasAttribute('data-part')) { tapPart(t.getAttribute('data-part')); return; }
  if (t.dataset.side) { ckSide = t.dataset.side; renderCheck(); return; }
  if (t.dataset.pkg) { setPkg(t.dataset.pkg); return; }
  if (t.dataset.ckvi) { if (carIn) carIn.setView(t.dataset.ckvi); return; }
  if (t.dataset.cv) { ckView = t.dataset.cv; renderCheck(); return; }
  if (t.dataset.ckv) { if (car3d) car3d.setView(t.dataset.ckv); return; }
  if (t.dataset.job) { openJob(S.jobs.find(j => j.id === t.dataset.job)); return; }
  if (t.dataset.client) { openClient(clientById(t.dataset.client)); return; }
  if (t.dataset.car) { const c = clientByName(F().client.value), v = c && c.vehicles.find(x => x.id === t.dataset.car); if (v) { F().vehicle.value = v.desc; if (v.size) form.size = v.size; refreshSheet(); } return; }
  if (t.dataset.save) { openSaving(S.savings.find(s => s.id === t.dataset.save)); return; }
  if (t.dataset.exp) { openExpense(S.expenses.find(x => x.id === t.dataset.exp)); return; }
  if (t.dataset.phview != null) { openViewer(t.dataset.phctx, +t.dataset.phview); return; }
  if (t.dataset.drive) { const d = S.drives.find(x => x.id === t.dataset.drive); if (d) openDrive(d); return; }
  if (t.dataset.taxset) { const x = S.taxSet.find(y => y.id === t.dataset.taxset); if (x) openTax(x); return; }
  if (t.dataset.ecat) { expCat = t.dataset.ecat; expChips(); return; }
  if (t.dataset.size) { form.size = t.dataset.size; refreshSheet(); return; }
  if (t.dataset.addonChip) { const id = t.dataset.addonChip; form.addons = form.addons.includes(id) ? form.addons.filter(x => x !== id) : [...form.addons, id]; refreshSheet(); return; }
  if (t.dataset.method) { form.method = form.method === t.dataset.method ? '' : t.dataset.method; refreshSheet(); return; }
  if (t.dataset.p) { period = t.dataset.p; renderMoney(); return; }
  if (t.dataset.doc) { openDoc(docById(t.dataset.doc)); return; }
  if (t.dataset.booking) { openBooking(bookingById(t.dataset.booking)); return; }
  if (t.dataset.jk) { jobKind = t.dataset.jk; renderJobs(); return; }
  if (t.dataset.bsize) { bform.size = t.dataset.bsize; refreshBookSheet(); return; }
  if (t.dataset.baddon) { const id = t.dataset.baddon; bform.addons = bform.addons.includes(id) ? bform.addons.filter(x => x !== id) : [...bform.addons, id]; refreshBookSheet(); return; }
  if (t.dataset.bcar) { const c = clientByName(BF().client.value), v = c && c.vehicles.find(x => x.id === t.dataset.bcar); if (v) { BF().vehicle.value = v.desc; if (v.size) bform.size = v.size; refreshBookSheet(); } return; }
  if (t.dataset.dk) { docKind = t.dataset.dk; renderDocs(); return; }
  if (t.dataset.dsize) { setDocSize(t.dataset.dsize); return; }
  if (t.dataset.dcar) { const c = clientByName(DF().client.value), v = c && c.vehicles.find(x => x.id === t.dataset.dcar); if (v) { DF().vehicle.value = v.desc; if (v.size && v.size !== dform.size) setDocSize(v.size); } return; }
  if (t.dataset.pmethod) { payMethod = payMethod === t.dataset.pmethod ? '' : t.dataset.pmethod; payChips(); return; }
  const act = t.dataset.act;
  if (act === 'newJob') openJob();
  else if (act === 'closeSheet') closeSheet();
  else if (act === 'checkUpdate') checkLive(true);
  else if (act === 'editShortcuts') openShortcuts();
  else if (act === 'startTimer') { const b = t.dataset.bid && bookingById(t.dataset.bid); startTimer(b || null); }
  else if (act === 'pauseTimer') pauseTimer();
  else if (act === 'finishTimer') finishTimer();
  else if (act === 'stopTimer') stopTimer();
  else if (act === 'wrapPlan') wrapPlan(t.dataset.plan);
  else if (act === 'wrapBook') wrapBook();
  else if (act === 'wrapCopy') wrapCopy();
  else if (act === 'wrapInvoice') { const j = wrapJob && S.jobs.find(x => x.id === wrapJob.id); if (j) { closeSheet(); editingJob = j; invoiceFromJob(); } }
  else if (act === 'wrapMiles') wrapMiles();
  else if (act === 'phAdd') pickPhotos(t.dataset.phfor, t.dataset.phkind === 'after' ? 'after' : 'before');
  else if (act === 'pvPrev') { if (viewAt > 0) { viewAt--; drawViewer(); } }
  else if (act === 'pvNext') { if (viewAt < viewList.length - 1) { viewAt++; drawViewer(); } }
  else if (act === 'pvClose') closeViewer();
  else if (act === 'pvShare') sharePhoto();
  else if (act === 'openFind') openFind();
  else if (act === 'findJobs') findJobs();
  else if (act === 'goHome') goView('home');
  else if (act === 'lookShelf') lookShelf();
  else if (act === 'lookMode') lookMode();
  else if (act === 'lookAuto') lookAuto();
  else if (act === 'lookTheme') lookTheme();
  else if (act === 'lookSimple') lookSimple();
  else if (act === 'lookSound') lookSound();
  else if (act === 'hubToggle') hubToggle(t.dataset.g);
  else if (act === 'postJob') openPost(t.dataset.jid);
  else if (act === 'copyJob') copyJob(t.dataset.jid);
  else if (act === 'jobInvoice') { const j = S.jobs.find(x => x.id === t.dataset.jid); if (j) { editingJob = j; invoiceFromJob(); } }
  else if (act === 'swPaid') { const d = docById(t.dataset.did); if (d && d.status !== 'paid') { editingDoc = d; openPay(d); } }
  else if (act === 'swSend') { const d = docById(t.dataset.did); if (d) { editingDoc = d; previewDoc(); } }
  else if (act === 'postShare') postShare();
  else if (act === 'postCopy') postCopy();
  else if (act === 'pvDel') removePhoto();
  else if (act === 'taxYear') { taxYear = t.dataset.y; renderTaxBlock(); }
  else if (act === 'newTax') openTax();
  else if (act === 'newDrive') openDrive();
  else if (act === 'deleteDrive') deleteDrive();
  else if (act === 'deleteTax') { if (await confirmBox('Delete this tax money entry?', 'Delete')) deleteTax(); }
  else if (act === 'exportMilesCsv') exportMilesCsv();
  else if (act === 'exportTaxCsv') exportTaxCsv();
  else if (act === 'wrapEdit') { const j = wrapJob && S.jobs.find(x => x.id === wrapJob.id); if (j) { closeSheet(); openJob(j); } }
  else if (act === 'scAdd') scChange(l => { if (l.length < SC_MAX) l.push(t.dataset.key); });
  else if (act === 'scDel') scChange(l => { const i = l.indexOf(t.dataset.key); if (i >= 0) l.splice(i, 1); });
  else if (act === 'scUp') scChange(l => { const i = l.indexOf(t.dataset.key); if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; });
  else if (act === 'openCheck') { const b = bookingById(t.dataset.bid); if (b) openCheck({ booking: b }); }
  else if (act === 'bookingCheck') { const b = editingBooking; if (b) openCheck({ booking: b }, () => openBooking(bookingById(b.id) || b)); }
  else if (act === 'jobCheck') { const j = editingJob; if (j) openCheck({ job: j }, () => openJob(S.jobs.find(x => x.id === j.id) || j)); }
  else if (act === 'closeCheck') closeCheck();
  else if (act === 'openStock') openStock('have');
  else if (act === 'openShopping') openStock('get');
  else if (act === 'supAdd') openSupEdit(null, true);
  else if (act === 'supAddGet') openSupEdit(null, false);
  else if (act === 'supSeed') supSeed();
  else if (act === 'supFill') supFill();
  else if (act === 'supCopy') supCopy();
  else if (act === 'supRefill') { const s = supById(t.dataset.sid); if (s) supRefill(s); }
  else if (act === 'supGot') { const s = supById(t.dataset.sid); if (s) supGot(s); }
  else if (act === 'upAdd' || act === 'upHave') upAdd(t.dataset.key, act === 'upHave');
  else if (act === 'lvlAdd') lvlAdd();
  else if (act === 'buildSet') buildSet();
  else if (act === 'deleteSup') { const s = editingSup; if (s && await confirmBox('Delete ' + s.name + '?', 'Delete')) { S.supplies = S.supplies.filter(x => x !== s); persist(); closeSheet(); render(); toast(s.name + ' deleted.'); } }
  else if (act === 'ckAllDone') setAllParts('green');
  else if (act === 'ckGoNext') goNext();
  else if (act === 'ckClear') { if (!curCheck || !checkCounts(curCheck).any || await confirmBox('Clear every part on this checklist?', 'Clear')) setAllParts(null); }
  else if (act === 'deleteJob') { if (await confirmBox('Delete this job?', 'Delete')) deleteJob(); }
  else if (act === 'useSuggest') { const sg = suggested(); if (sg) { F().amount.value = sg.total; form.amountTouched = false; refreshSheet(); } }
  else if (act === 'save20' || act === 'save30') { const f = F(); const base = num(f.amount.value) + num(f.tip.value); f.saved.value = base ? r2(base * (act === 'save20' ? .2 : .3)) : ''; }
  else if (act === 'newSaving') openSaving();
  else if (act === 'newExpense') openExpense();
  else if (act === 'deleteExpense') { if (await confirmBox('Delete this expense?', 'Delete')) deleteExpense(); }
  else if (act === 'remindSent') { const c = clientById(t.dataset.cid); if (c) setTimeout(() => toast('If you sent the reminder, book them when they answer.', 'Book now', () => { closeSheet(); openBooking(null, { client: c }); }), 800); }
  else if (act === 'bookDue') { const c = clientById(t.dataset.cid); if (c) { closeSheet(); const st = clientStats(c); openBooking(null, { client: c }); if (st.next && st.next > today()) BF().date.value = st.next; } }
  else if (act === 'skipDue') { const c = clientById(t.dataset.cid); if (c) { const st = clientStats(c), before = c.skipUntil; c.skipUntil = st.next; c.updatedAt = now(); persist(); if (!$('#clientSheet').hidden) openClient(c); render(); toast(`Skipped ${firstName(c.name)}'s visit due ${shortDate(st.next)}`, 'Undo', () => { c.skipUntil = before; c.updatedAt = now(); persist(); if (!$('#clientSheet').hidden) openClient(c); render(); }); } }
  else if (act === 'sentVia') { const d = editingDoc; if (d) tearOff(d, d.status === 'paid' ? 'Paid' : 'Sent'); if (d && d.status === 'draft') setTimeout(() => toast('If you sent it, mark it as sent.', 'Mark sent', () => { Object.assign(d, { status: 'sent', updatedAt: now() }); persist(); render(); }), 800); }
  else if (act === 'exportExpCsv') exportExpCsv();
  else if (act === 'newClient') openClient();
  else if (act === 'jobForClient') { const c = editingClient; closeSheet(); openJob(null, c); }
  else if (act === 'addCar') { cars.push({ id: uid(), desc: '', size: '' }); carRows(); const ins = $('#carRows').querySelectorAll('input'); ins[ins.length - 1].focus(); }
  else if (act === 'delCar') { const id = t.closest('[data-carrow]').dataset.carrow; cars = cars.filter(v => v.id !== id); carRows(); }
  else if (act === 'deleteClient') { if (await confirmBox('Delete this client? Their jobs stay in your records.', 'Delete')) deleteClient(); }
  else if (act === 'exportClientsCsv') exportClientsCsv();
  else if (act === 'newDoc') openDoc(null, { kind: docKind });
  else if (act === 'newBooking') openBooking();
  else if (act === 'bookForClient') { const c = editingClient; closeSheet(); openBooking(null, { client: c }); }
  else if (act === 'pasteBookings') openPaste();
  else if (act === 'pasteFromClipboard') { try { $('#pasteText').value = await navigator.clipboard.readText(); parsed = parseBookings($('#pasteText').value); showParsed(); } catch (err) { toast('Your phone didn\'t allow that. Press and hold in the box and tap Paste.'); } }
  else if (act === 'readPaste') { parsed = parseBookings($('#pasteText').value); showParsed(); }
  else if (act === 'addParsed') addParsed();
  else if (act === 'showUp') { e.preventDefault(); jobKind = 'up'; location.hash = '#jobs'; }
  else if (act === 'bookingDone') bookingDone();
  else if (act === 'cancelBooking') { if (await confirmBox('Mark this booking as cancelled? It leaves your schedule, and you can put it back later.', 'Cancelled')) { bookingStatus('cancelled'); toast('Booking marked cancelled'); } }
  else if (act === 'rebook') { bookingStatus('booked'); toast('Back on the schedule'); }
  else if (act === 'bookingJob') { const j = S.jobs.find(x => x.id === editingBooking.jobId); if (j) openJob(j); }
  else if (act === 'bookingQuote') {
    const b = commitBooking(); closeSheet(); openDoc(null, { kind: 'quote', client: clientById(b.clientId) });
    DF().vehicle.value = b.vehicle || DF().vehicle.value; dform.size = b.size || dform.size;
    const svc = S.settings.services.find(x => x.id === b.serviceId);
    if (svc) dform.lines.push({ id: uid(), desc: svc.name, qty: 1, price: svcPrice(svc, dform.size) ?? '', svc: svc.id, auto: true });
    (b.addonIds || []).forEach(id => { const a = S.settings.addons.find(x => x.id === id); if (a) dform.lines.push({ id: uid(), desc: a.name, qty: 1, price: a.price || 0 }); });
    refreshDocSheet();
  }
  else if (act === 'deleteBooking') { if (await confirmBox('Delete this booking?', 'Delete')) deleteBooking(); }
  else if (act === 'quoteForClient') { const c = editingClient; closeSheet(); openDoc(null, { kind: 'quote', client: c }); }
  else if (act === 'addLine') { dform.lines.push({ id: uid(), desc: '', qty: 1, price: '' }); lineRows(); const ins = $('#lineRows').querySelectorAll('[data-lf="desc"]'); ins[ins.length - 1].focus(); }
  else if (act === 'delLine') { const id = t.closest('[data-line]').dataset.line; dform.lines = dform.lines.filter(l => l.id !== id); lineRows(); docTotalLive(); }
  else if (act === 'deleteDoc') { if (await confirmBox('Delete this ' + DOC_LABEL[editingDoc.kind].toLowerCase() + '?' + (editingDoc.jobId ? ' The job it\'s linked to stays in your earnings.' : ''), 'Delete')) deleteDoc(); }
  else if (act === 'previewDoc') previewDoc();
  else if (act === 'backToDoc') openDoc(editingDoc);
  else if (act === 'shareDoc') shareDoc();
  else if (act === 'printDoc') window.print();
  else if (act === 'markSent') setStatus('sent');
  else if (act === 'acceptQuote') setStatus('accepted');
  else if (act === 'declineQuote') setStatus('declined');
  else if (act === 'reopenDoc') setStatus('sent');
  else if (act === 'quoteToInvoice') quoteToInvoice();
  else if (act === 'openInvoice') openDoc(docById(editingDoc.invoiceId));
  else if (act === 'markPaid') openPay();
  else if (act === 'unpayDoc') unpayDoc();
  else if (act === 'openDocJob') { const j = S.jobs.find(x => x.id === editingDoc.jobId); if (j) openJob(j); }
  else if (act === 'invoiceFromJob') invoiceFromJob();
  else if (act === 'deleteSaving') { if (await confirmBox('Delete this savings entry?', 'Delete')) deleteSaving(); }
  else if (act === 'exportJson') exportJson();
  else if (act === 'exportJsonLite') exportJson(false);
  else if (act === 'exportCsv') exportCsv();
  else if (act === 'exportSchedule') exportSchedule();
  else if (act === 'towelSetup') towelSetup(false);
  else if (act === 'towelSetupOne') towelSetup(true);
  else if (act === 'towelAdd') openTowelEdit(null);
  else if (act === 'towelEdit') openTowelEdit(pileById(t.dataset.tid));
  else if (act === 'towelWash') towelWash(t.dataset.tid);
  else if (act === 'lowBasket') lowBasket(false);
  else if (act === 'lowCopy') lowBasket(true);
  else if (act === 'towelSw') { pileSwatch = t.dataset.tsw; towelSwatches(); }
  else if (act === 'deleteTowel') { if (await confirmBox('Delete this towel color?', 'Delete')) deleteTowel(); }
  else if (act === 'pickupOpen') openPickup();
  else if (act === 'pickupDone' || act === 'pickupDelay' || act === 'pickupBack') pickupAct(act);
  else if (act === 'pickupOk') { pickupTouch(); renderPickup(); }
  else if (act === 'pickupCopy') pickupCopy();
  else if (act === 'worthOpen') openWorth(t.dataset.key);
  else if (act === 'worthJobs') { const v = worthOf(worthKey), n = T.whole(t.dataset.n); if (n) { v.jobs = n; persist(); renderWorth(); } }
  else if (act === 'addService') { S.settings.services.push({ id: uid(), name: 'New service', prices: { sedan: null, two: null, three: null } }); persist(); renderMore(); }
  else if (act === 'addAddon') { S.settings.addons.push({ id: uid(), name: 'New add-on', price: 0 }); persist(); renderMore(); }
  else if (act === 'delService') { const id = t.closest('[data-svc]').dataset.svc; if (S.settings.services.length > 1) { S.settings.services = S.settings.services.filter(s => s.id !== id); persist(); renderMore(); } }
  else if (act === 'delAddon') { const id = t.closest('[data-addon]').dataset.addon; S.settings.addons = S.settings.addons.filter(a => a.id !== id); persist(); renderMore(); }
  else if (act === 'eraseAll') {
    if (await confirmBox('Erase every job, savings entry and price on this phone? Save a backup first if you might want them.', 'Erase')) {
      S = freshState(); await clearPhotos(); persist(); render(); toast('Everything on this phone was erased.');
    }
  }
});
$('#jobForm').addEventListener('submit', saveJob);
$('#towelForm').addEventListener('submit', saveTowel);
$('#worthForm').addEventListener('input', onWorthInput);
$('#worthForm').addEventListener('submit', e => { e.preventDefault(); closeSheet(); renderStock(); });
$('#pickupForm').addEventListener('submit', e => e.preventDefault());
$('#pickupForm').addEventListener('input', e => {
  const pk = pickupState(); if (!pk) return; const el = e.target;
  if (el.name === 'readyBy') { if (T.toMin(el.value) !== null) pk.readyBy = el.value; }
  else if (el.name === 'tomorrow') pk.tomorrow = el.checked;
  else if (el.name === 'handoff') pk.handoff = T.whole(el.value, 120);
  else if (el.dataset.pstep != null) { const s = pk.steps[+el.dataset.pstep]; if (s) s.mins = T.whole(el.value, 600); }
  pk.touched = now(); persist(); renderPickup(true);
});
document.addEventListener('change', e => { if (e.target.id === 'towelLoad' && towels()) { S.towels.perLoad = T.whole(e.target.value, 200) || 8; S.towels.updatedAt = now(); persist(); renderStock(); } });
$('#saveForm').addEventListener('submit', saveSaving);
$('#expForm').addEventListener('submit', saveExpense);
$('#driveForm').addEventListener('submit', saveDrive);
$('#photoPick').addEventListener('change', e => addPicked([...(e.target.files || [])]));
$('#taxForm').addEventListener('submit', saveTax);
$('#taxBlock').addEventListener('change', setTaxInputs);
$('#jobForm').elements.client.addEventListener('input', jobMilesGuess);
$('#jobForm').elements.miles.addEventListener('input', () => { form.milesGuess = false; });
$('#supForm').addEventListener('submit', saveSup);
$('#remindDays').addEventListener('input', e => { const v = parseInt(e.target.value, 10); S.settings.remindDays = Number.isFinite(v) && v >= 0 ? Math.min(v, 30) : 3; persist(); });
$('#clientForm').addEventListener('submit', saveClient);
$('#docForm').addEventListener('submit', saveDoc);
$('#bookForm').addEventListener('submit', saveBooking);
$('#bookService').addEventListener('change', bookSuggest);
$('#bookForm').elements.client.addEventListener('input', () => { const c = clientByName(BF().client.value); const f = BF(); if (c && !editingBooking) { if (!f.phone.value) f.phone.value = c.phone || ''; if (!f.email.value) f.email.value = c.email || ''; if (!f.address.value) f.address.value = c.area || ''; } refreshBookSheet(); });
$('#pasteResult').addEventListener('change', e => { const i = e.target.dataset.pick; if (i == null) return; parsed[+i]._pick = e.target.checked; const n = parsed.filter(b => b._pick).length, btn = $('#addParsedBtn'); btn.textContent = `Add ${n} ${n === 1 ? 'booking' : 'bookings'}`; btn.disabled = !n; });
$('#payForm').addEventListener('submit', savePay);
$('#addFromList').addEventListener('change', e => addFromList(e.target.value));
$('#lineRows').addEventListener('input', e => { const row = e.target.closest('[data-line]'); const l = row && dform.lines.find(x => x.id === row.dataset.line); if (!l) return; const k = e.target.dataset.lf; l[k] = e.target.value; if (k === 'price') l.auto = false; docTotalLive(); });
$('#docForm').elements.discount.addEventListener('input', docTotalLive);
$('#docForm').elements.client.addEventListener('input', refreshDocCars);
$('#docForm').elements.date.addEventListener('change', e => { if (dform.kind === 'invoice' && !editingDoc) DF().due.value = e.target.value; });
document.querySelectorAll('[data-biz]').forEach(i => i.addEventListener('input', () => { const k = i.dataset.biz; S.settings.biz[k] = k === 'quoteDays' ? (parseInt(i.value, 10) || 14) : i.value; persist(); if (['ig', 'fb', 'tt', 'gb'].includes(k)) renderSocialLinks(); }));
$('#postPics').addEventListener('click', e => { const b = e.target.closest('[data-ppick]'); if (b) togglePostPic(b.dataset.ppick); });
$('#postCombo').addEventListener('change', preparePost);
$('#carRows').addEventListener('input', e => { const row = e.target.closest('[data-carrow]'); const v = row && cars.find(x => x.id === row.dataset.carrow); if (v) v[e.target.dataset.cf] = e.target.value; });
$('#carRows').addEventListener('change', e => { const row = e.target.closest('[data-carrow]'); const v = row && cars.find(x => x.id === row.dataset.carrow); if (v) v[e.target.dataset.cf] = e.target.value; });
$('#jobForm').elements.client.addEventListener('input', refreshCars);
$('#clientSearch').addEventListener('input', renderClients);
$('#serviceSel').addEventListener('change', refreshSheet);
$('#jobForm').elements.amount.addEventListener('input', () => { if (!form.amountTouched) { form.amountTouched = true; refreshSheet(); } });
$('#search').addEventListener('input', renderJobs);
$('#findQ').addEventListener('input', renderFind);
$('#findList').addEventListener('click', e => { if (e.target.closest('[data-sc],[data-client]') && openEl && openEl.id === 'findSheet') setTimeout(() => { if (openEl && openEl.id === 'findSheet') closeSheet(); }, 0); }, true);
$('#priceEditor').addEventListener('input', onPriceInput);
$('#addonEditor').addEventListener('input', onPriceInput);
$('#goalInput').addEventListener('input', e => { S.settings.goal = num(e.target.value); persist(); });
$('#weekStart').addEventListener('change', e => { S.settings.weekStart = Number(e.target.value); persist(); });
$('#importFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target === s) closeSheet(); }));
document.addEventListener('keydown', e => {
  if (!$('#photoView').hidden && $('#confirm').hidden) { if (e.key === 'Escape') closeViewer(); else if (e.key === 'ArrowLeft' && viewAt > 0) { viewAt--; drawViewer(); } else if (e.key === 'ArrowRight' && viewAt < viewList.length - 1) { viewAt++; drawViewer(); } return; }
  if (e.key === 'Escape') { if (!$('#confirm').hidden) $('#confirmNo').click(); else closeSheet(); }
});
window.addEventListener('hashchange', route);
const net = () => { $('#netPill').hidden = navigator.onLine; };
window.addEventListener('online', net); window.addEventListener('offline', net);

let asked = false;
async function askPersist() {
  if (asked) return; asked = true;
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
}

/* ---------- start ---------- */
/* ---------- 1.15 look and feel: a shelf at the top with day/night, theme, Simple mode and sound ----------
   Kept in its own small store, not in backups, because how the app looks is a choice for this phone. */
const LOOK_KEY = 'hb-look';
const THEMES = [
  { k: 'sc', n: 'Spring Cleaning', c: ['#1d3b2a', '#f2a37b', '#f7f1e6'], bar: ['#1d3b2a', '#1d3b2a'] },
  { k: 'showroom', n: 'Showroom', c: ['#10151d', '#8ab4ff', '#ffffff'], bar: ['#10151d', '#0b0f15'] },
  { k: 'garage', n: 'Garage night', c: ['#1c1c20', '#c6ff3d', '#e9e9e6'], bar: ['#1c1c20', '#0f0f12'] }
];
let look = { mode: 'auto', theme: 'sc', simple: false, sound: true };
try { Object.assign(look, JSON.parse(localStorage.getItem(LOOK_KEY) || '{}')); } catch (e) {}
if (!THEMES.some(t => t.k === look.theme)) look.theme = 'sc';
if (!['auto', 'day', 'night'].includes(look.mode)) look.mode = 'auto';
const darkMQ = (() => { try { return matchMedia('(prefers-color-scheme: dark)'); } catch (e) { return null; } })();
function phoneDark() { return !!(darkMQ && darkMQ.matches); }
function isDark() { return look.mode === 'night' || (look.mode === 'auto' && phoneDark()); }
function saveLook() { try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch (e) {} }
function applyLook() {
  const d = document.documentElement, th = THEMES.find(t => t.k === look.theme) || THEMES[0];
  if (look.theme === 'sc') d.removeAttribute('data-theme'); else d.setAttribute('data-theme', look.theme);
  d.toggleAttribute('data-dark', isDark());
  d.toggleAttribute('data-simple', !!look.simple);
  let m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', th.bar[isDark() ? 1 : 0]);
  renderShelf();
}
const LK_IC = {
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7Z"/></svg>',
  palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8h2.1A4.3 4.3 0 0 0 21 10.7C21 6.4 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.2" r="1.2"/></svg>',
  simple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 19 8 6h1.2l4.5 13M5 15h7"/><path d="M15.5 19l3-8.2h.9l3 8.2M16.5 16.5h4.9"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>'
};
function renderShelf() {
  const el = $('#lkMode'); if (!el) return;
  const dk = isDark(), th = THEMES.find(t => t.k === look.theme) || THEMES[0];
  el.innerHTML = `${dk ? LK_IC.moon : LK_IC.sun}<b>${dk ? 'Night' : 'Day'}</b><span>${look.mode === 'auto' ? 'Matches phone' : 'Tap to switch'}</span>`;
  el.setAttribute('aria-label', (dk ? 'Night mode' : 'Day mode') + '. Tap for ' + (dk ? 'day' : 'night'));
  $('#lkTheme').innerHTML = `${LK_IC.palette}<b>${esc(th.n)}</b><span class="sw">${th.c.map(c => `<i style="--c:${c}"></i>`).join('')}</span>`;
  $('#lkTheme').setAttribute('aria-label', 'Theme: ' + th.n + '. Tap for the next theme');
  $('#lkSimple').innerHTML = `${LK_IC.simple}<b>Simple</b><span>${look.simple ? 'On' : 'Off'}</span>`;
  $('#lkSimple').classList.toggle('on', !!look.simple); $('#lkSimple').setAttribute('aria-pressed', !!look.simple);
  $('#lkSound').innerHTML = `${look.sound ? LK_IC.soundOn : LK_IC.soundOff}<b>Sounds</b><span>${look.sound ? 'On' : 'Off'}</span>`;
  $('#lkSound').classList.toggle('on', !!look.sound); $('#lkSound').setAttribute('aria-pressed', !!look.sound);
  $('#lkAuto').hidden = look.mode === 'auto';
}
function shelfOpen() { return !$('#lookShelf').hidden; }
function lookShelf(open) {
  const want = open === undefined ? !shelfOpen() : !!open;
  $('#lookShelf').hidden = !want; $('#shelfScrim').hidden = !want;
  $('#lookTab').setAttribute('aria-expanded', want);
  if (want) renderShelf();
}
function spin(el) { if (!el) return; el.classList.remove('spin'); void el.offsetWidth; el.classList.add('spin'); setTimeout(() => el.classList.remove('spin'), 420); }
function lookChange(fn, el) { fn(); saveLook(); applyLook(); spin(el); }
function lookMode() { lookChange(() => { look.mode = isDark() ? 'day' : 'night'; }, $('#lkMode')); }
function lookAuto() { lookChange(() => { look.mode = 'auto'; }, $('#lkMode')); }
function lookTheme() { lookChange(() => { const i = THEMES.findIndex(t => t.k === look.theme); look.theme = THEMES[(i + 1) % THEMES.length].k; }, $('#lkTheme')); }
function lookSimple() { lookChange(() => { look.simple = !look.simple; }, $('#lkSimple')); }
function lookSound() { lookChange(() => { look.sound = !look.sound; }, $('#lkSound')); if (look.sound) sfx('pop'); }
/* pull down on the green bar to open the shelf, push it up to close */
function shelfSwipe() {
  let st = null;
  const top = $('.top');
  top.addEventListener('touchstart', e => { if (e.touches.length !== 1 || e.target.closest('input,select,textarea,.shelfrow')) { st = null; return; } st = { y: e.touches[0].clientY, x: e.touches[0].clientX }; }, { passive: true });
  top.addEventListener('touchend', e => {
    if (!st) return; const t = e.changedTouches[0], dy = t.clientY - st.y, dx = Math.abs(t.clientX - st.x); st = null;
    if (dx > 40) return;
    if (dy > 32 && !shelfOpen()) lookShelf(true); else if (dy < -32 && shelfOpen()) lookShelf(false);
  }, { passive: true });
}
function lookInit() {
  if (darkMQ) { const f = () => { if (look.mode === 'auto') applyLook(); }; darkMQ.addEventListener ? darkMQ.addEventListener('change', f) : darkMQ.addListener && darkMQ.addListener(f); }
  applyLook(); shelfSwipe();
  /* a quiet tick on taps, when sounds are on */
  document.addEventListener('click', e => { if (e.target.closest('button,a,.chip,[data-sc]') && !e.target.closest('[data-nosfx]')) sfx('tap'); }, true);
}

/* little sounds, made on the phone itself, no files. Ambient audio follows the silent switch and doesn't stop music.
   1.15.1: lower and warmer. Taps are a soft wooden thock, rewards are low marimba-like notes, all through a gentle
   low-pass filter so nothing is bright or twangy. Each note: [pitch, start, length, wave, volume, pitch it slides to]. */
let actx = null, sfxOut = null;
const SFX = {
  tap: [[170, 0, .075, 'sine', .07, 88], [340, 0, .025, 'sine', .012, 170]],
  pop: [[262, 0, .13, 'sine', .07, 220], [349, .06, .16, 'sine', .05, 294]],
  done: [[131, 0, .9, 'sine', .045], [262, 0, .55, 'sine', .075], [330, .1, .55, 'sine', .065], [392, .2, .6, 'sine', .06], [523, .32, .95, 'sine', .055]],
  coin: [[440, 0, .12, 'sine', .065, 415], [659, .08, .5, 'sine', .055]],
  rip: [],
  sparkle: [[196, 0, 1, 'sine', .04], [392, 0, .45, 'sine', .06], [494, .09, .45, 'sine', .055], [587, .18, .5, 'sine', .05], [784, .28, .9, 'sine', .045]]
};
function sfx(kind) {
  if (!look.sound || !SFX[kind]) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!actx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
      actx = new AC();
      try { sfxOut = actx.createBiquadFilter(); sfxOut.type = 'lowpass'; sfxOut.frequency.value = 1400; sfxOut.Q.value = .5; sfxOut.connect(actx.destination); } catch (e) { sfxOut = null; }
    }
    if (actx.state === 'suspended') actx.resume();
    const t0 = actx.currentTime + .01, out = sfxOut || actx.destination, soft = kind === 'tap' ? .004 : .018;
    if (kind === 'rip') { ripSound(t0, out); return; }
    SFX[kind].forEach(([f, at, dur, type, vol, f2]) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t0 + at);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + at + dur * .6);
      g.gain.setValueAtTime(.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + soft); g.gain.exponentialRampToValueAtTime(.0001, t0 + at + dur);
      o.connect(g); g.connect(out); o.start(t0 + at); o.stop(t0 + at + dur + .05);
    });
  } catch (e) {}
}
/* a shine sweeps across the whole screen, with a few twinkles */
function shineSweep() {
  if (!moving()) return;
  const s = document.createElement('div'); s.className = 'sweep'; s.setAttribute('aria-hidden', 'true');
  document.body.appendChild(s); setTimeout(() => s.remove(), 1100);
  const w = window.innerWidth || 375, h = window.innerHeight || 700;
  for (let i = 0; i < 5; i++) setTimeout(() => {
    const p = document.createElement('div'); p.className = 'twinkle'; p.setAttribute('aria-hidden', 'true');
    p.style.left = Math.round(w * (.15 + Math.random() * .7)) + 'px'; p.style.top = Math.round(h * (.18 + Math.random() * .5)) + 'px';
    p.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 1.5c.6 4.9 2.6 6.9 7.5 7.5-4.9.6-6.9 2.6-7.5 7.5-.6-4.9-2.6-6.9-7.5-7.5 4.9-.6 6.9-2.6 7.5-7.5Z"/></svg>';
    document.body.appendChild(p); setTimeout(() => p.remove(), 950);
  }, 120 + i * 110);
}

/* ---------- 1.16: hold to pin, swipe rows, receipt paper that tears off ---------- */
/* hold any tile on Home for about half a second to pin it to the top, or take it off */
function pinToggle(k) {
  if (!SC[k]) return;
  const list = myShortcuts(), on = list.includes(k), before = list.slice();
  if (!on && list.length >= SC_MAX) { sfx('pop'); toast(`Pinned holds ${SC_MAX}. Hold a pinned tile to take it off first.`); return; }
  S.settings.pinHeld = true;
  scChange(l => { if (on) l.splice(l.indexOf(k), 1); else l.push(k); });
  renderShortcuts(); renderHub(); sfx('pop');
  const el = document.querySelector(on ? `#hub [data-sc="${k}"],#hub [data-pin="${k}"]` : `#scGrid [data-sc="${k}"],#scGrid [data-pin="${k}"]`);
  if (el && moving()) { el.classList.add('pinpop'); setTimeout(() => el.classList.remove('pinpop'), 500); }
  toast(on ? SC[k].n + ' is off Pinned' : SC[k].n + ' is pinned at the top', 'Undo', () => { S.settings.shortcuts = cleanShortcuts(before); persist(); renderShortcuts(); renderHub(); });
}
const pinTile = el => el && el.closest && el.closest('#hub [data-sc],#hub [data-pin],#scGrid [data-sc],#scGrid [data-pin]');
const pinKey = t => t.dataset.sc || t.dataset.pin;
function pinSetup() {
  let timer = 0, x0 = 0, y0 = 0, fired = false, held = null;
  const cancel = () => { clearTimeout(timer); if (held) held.classList.remove('holding'); held = null; };
  const fire = t => { fired = true; cancel(); pinToggle(pinKey(t)); setTimeout(() => { fired = false; }, 700); };
  document.addEventListener('touchstart', e => {
    cancel(); const t = pinTile(e.target); if (!t || e.touches.length > 1) return;
    const p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; held = t; t.classList.add('holding');
    timer = setTimeout(() => fire(t), 480);
  }, { passive: true });
  document.addEventListener('touchmove', e => { if (!held) return; const p = e.touches[0]; if (Math.abs(p.clientX - x0) > 10 || Math.abs(p.clientY - y0) > 10) cancel(); }, { passive: true });
  document.addEventListener('touchend', cancel, { passive: true });
  document.addEventListener('touchcancel', cancel, { passive: true });
  document.addEventListener('contextmenu', e => { const t = pinTile(e.target); if (!t) return; e.preventDefault(); if (!fired) fire(t); }, true);
  document.addEventListener('click', e => { if (fired && pinTile(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}

/* swipe a job or invoice left to show its quick buttons */
let swOpen = null, swPeeked = false;
function swShut(r) { if (!r) return; r.classList.remove('open'); r.style.removeProperty('--sx'); if (swOpen === r) swOpen = null; }
function swSetup() {
  let row = null, x0 = 0, y0 = 0, dx = 0, mode = '', w = 0, base = 0;
  document.addEventListener('touchstart', e => {
    const r = e.target.closest('.swrow');
    if (swOpen && swOpen !== r) swShut(swOpen);
    row = null; if (!r || e.target.closest('.swacts') || e.touches.length > 1) return;
    const p = e.touches[0]; row = r; x0 = p.clientX; y0 = p.clientY; mode = '';
    w = (r.querySelector('.swacts') || {}).offsetWidth || 0; base = r.classList.contains('open') ? -w : 0; dx = base;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!row) return; const p = e.touches[0], mx = p.clientX - x0, my = p.clientY - y0;
    if (!mode) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; mode = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y'; if (mode === 'x') row.classList.add('drag'); }
    if (mode !== 'x') return;
    if (e.cancelable) e.preventDefault();
    dx = Math.max(-w - 36, Math.min(0, base + mx)); row.style.setProperty('--sx', dx + 'px');
  }, { passive: false });
  const end = () => {
    const r = row; row = null; if (!r) return; r.classList.remove('drag');
    if (mode !== 'x') return;
    r.dataset.swiped = '1'; setTimeout(() => { delete r.dataset.swiped; }, 400);
    if (dx < -w * .4 && w) { r.classList.add('open'); r.style.setProperty('--sx', -w + 'px'); swOpen = r; sfx('tap');
      if (!S.settings.swipeHinted) { S.settings.swipeHinted = true; persist(); } }
    else swShut(r);
  };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
  /* a tap on an open row closes it; a swipe never counts as a tap; a quick button closes its row after it runs */
  document.addEventListener('click', e => {
    const r = e.target.closest('.swrow');
    if (r && e.target.closest('.swacts')) { setTimeout(() => swShut(r), 0); return; }
    if (r && (r.dataset.swiped || r.classList.contains('open'))) { e.preventDefault(); e.stopImmediatePropagation(); swShut(r); return; }
    if (swOpen && !r) swShut(swOpen);
  }, true);
}
/* the first time, the newest job slides open a little to show it can */
function swPeek() {
  if (swPeeked || S.settings.swipeHinted || !moving()) return;
  const r = $('#recent .swrow'); if (!r) return;
  swPeeked = true; r.classList.add('peek'); setTimeout(() => r.classList.remove('peek'), 2600);
}
/* log the same job again: same client, car, service, size and price, dated today */
function copyJob(id) {
  const j = S.jobs.find(x => x.id === id); if (!j) return;
  openJob(null, clientById(j.clientId) || null);
  const f = F();
  f.client.value = (clientById(j.clientId) || {}).name || j.client || '';
  f.vehicle.value = j.vehicle || '';
  if (j.serviceId && [...f.service.options].some(o => o.value === j.serviceId)) f.service.value = j.serviceId;
  form.size = j.size || 'sedan'; form.addons = (j.addons || []).map(a => a.id).filter(a => S.settings.addons.some(x => x.id === a));
  if (j.amount) { f.amount.value = j.amount; form.amountTouched = true; }
  refreshSheet();
  $('#sheetTitle').textContent = 'Log it again';
}

/* a little paper slip tears off when you mark an invoice paid or send one */
function tearOff(d, word) {
  if (!d) return;
  sfx('rip');
  if (!moving()) return;
  const s = document.createElement('div'); s.className = 'tearslip'; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<div class="ts-top">${esc(S.settings.biz.name || 'Spring Cleaning')}</div><div class="ts-row"><span>${esc(d.number || '')}</span><b>${esc(money(docTotal(d)))}</b></div><div class="ts-row"><span>${esc(d.client ? firstName(d.client) : '')}</span><span>${esc(shortDate(today()))}</span></div><div class="ts-stamp">${esc(word)}</div>`;
  document.body.appendChild(s); setTimeout(() => s.remove(), 1700);
}
/* a soft paper rip: a short burst of filtered noise that slides down in pitch */
function ripSound(t0, out) {
  if (!actx.createBuffer || !actx.createBufferSource) return;
  const sr = actx.sampleRate || 44100, len = Math.floor(sr * .28), buf = actx.createBuffer(1, len, sr), ch = buf.getChannelData(0);
  let grain = 0;
  for (let i = 0; i < len; i++) {
    if (i % 160 === 0) grain = .25 + Math.random() * .75;
    const env = Math.min(1, i / (sr * .02)) * Math.pow(1 - i / len, 1.5);
    ch[i] = (Math.random() * 2 - 1) * grain * env;
  }
  const src = actx.createBufferSource(), bp = actx.createBiquadFilter(), g = actx.createGain();
  src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = .7;
  bp.frequency.setValueAtTime(1000, t0); bp.frequency.exponentialRampToValueAtTime(380, t0 + .26);
  g.gain.value = .12;
  src.connect(bp); bp.connect(g); g.connect(out); src.start(t0); src.stop(t0 + .32);
}

const NEW_HOME = 'https://flapjackarcade.github.io/spring-cleaning-home-base/';
let inFrame = false;
try { inFrame = window.top !== window; } catch (e) { inFrame = true; }
(async () => {
  const saved = await load();
  S = migrate(saved && saved.settings ? saved : freshState());
  if (!saved || saved.v !== 6) persist();
  sweepPhotos();
  const top = $('.top'), setTop = () => document.documentElement.style.setProperty('--toph', top.offsetHeight + 'px');
  setTop(); if ('ResizeObserver' in window) new ResizeObserver(setTop).observe(top);
  sheetSwipe(); pinSetup(); swSetup();
  lookInit();
  $('.tabs').addEventListener('click', e => { const a = e.target.closest('a[data-v]'); if (a && a.dataset.v === view) { e.preventDefault(); window.scrollTo({ top: 0, behavior: moving() ? 'smooth' : 'auto' }); } });
  net(); route();
  if (inFrame) $('#previewBanner').hidden = false;
  /* A copy opened from a GitHub preview link stays frozen at that version, so point to the live app. */
  const pv = location.hostname.match(/^deploy-preview-\d+--(.+)$/);
  /* 1.13.2: Home Base moved to free GitHub Pages hosting. A copy still opened from Netlify says where to go. */
  if (!pv && !inFrame && /\.netlify\.app$/.test(location.hostname)) { $('#copyBanner').innerHTML = `Home Base moved to a new free address. Save a backup here first (More, Save a backup), then <a href="${esc(NEW_HOME)}">open the new address</a>, add it to your Home Screen and use Restore.`; $('#copyBanner').hidden = false; }
  if (pv && !inFrame) { const live = 'https://' + pv[1] + '/'; $('#copyBanner').innerHTML = `This is a preview copy, so it won't get new versions. <a href="${esc(live)}">Open the live app</a>, and use More, Save a backup here, then Restore there to bring your jobs.`; $('#copyBanner').hidden = false; }
  if ('serviceWorker' in navigator && !inFrame) {
    try {
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      const offer = w => toast('A new version of Home Base is ready.', 'Reload', () => w.postMessage('skip'));
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
      });
      navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'hb-hello' && e.source) e.source.postMessage('hb-here'); });
      /* A new version took over. Reload now, or wait until an open form is closed so nothing typed is lost. */
      let reloaded = false;
      const reloadNow = () => { if (!reloaded) { reloaded = true; location.reload(); } };
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!openEl) return reloadNow();
        toast('Home Base updated. It will reload when you close this form.', 'Reload', reloadNow);
        const wait = setInterval(() => { if (!openEl) { clearInterval(wait); reloadNow(); } }, 1000);
      });
    } catch (e) {}
  }
  checkLive(false);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkLive(false); });
})();
}
