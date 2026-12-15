/* Spring Cleaning home base. Everything is stored on this phone (IndexedDB, with localStorage as a fallback). */
{
const VERSION = '1.1.2';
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
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();

function freshState() {
  return {
    v: 2, jobs: [], savings: [], clients: [],
    settings: {
      goal: 500, weekStart: 1, lastBackup: null,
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
const sum = (arr, f) => r2(arr.reduce((a, x) => a + f(x), 0));
const sizeName = k => (SIZES.find(s => s[0] === k) || [, ''])[1];
const svcName = id => (S.settings.services.find(s => s.id === id) || {}).name || '';
const jobService = j => j.serviceName || svcName(j.serviceId) || 'Job';

let S = null, view = 'home', period = 'week', editingJob = null, editingSave = null, editingClient = null;
const VIEWS = ['home', 'jobs', 'clients', 'money', 'more'];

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
  st.jobs ||= []; st.savings ||= []; st.clients ||= [];
  st.clients.forEach(c => { c.vehicles ||= []; });
  const before = S; S = st;
  st.jobs.forEach(j => {
    if (j.clientId && clientById(j.clientId)) return;
    const c = ensureClient(j.client, j.vehicle, j.size);
    j.clientId = c ? c.id : '';
  });
  S = before;
  st.v = 2;
  return st;
}
const clientJobs = c => S.jobs.filter(j => j.clientId === c.id);
function clientStats(c) {
  const js = clientJobs(c).sort((a, b) => b.date.localeCompare(a.date));
  const last = js[0] ? js[0].date : null;
  let next = null, due = false;
  if (c.plan && last) { const d = parse(last); d.setDate(d.getDate() + Number(c.plan)); next = ymd(d); due = d <= addDays(new Date(), 2); }
  return { js, spent: sum(js, total), last, next, due };
}
function addDays(d, n) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + n); return x; }
function dueText(st) {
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
  const bits = [shortDate(j.date), j.vehicle || sizeName(j.size), jobService(j)].filter(Boolean);
  return `<button class="job" data-job="${esc(j.id)}"><b>${esc(j.client || 'No name')}</b><span class="amt">${money(total(j))}</span><span class="sub">${esc(bits.join(' · '))}</span></button>`;
}
function sortedJobs() { return [...S.jobs].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '')); }

function renderHome() {
  const wk = jobsBetween(...weekRange()), mo = jobsBetween(...monthRange());
  $('#hWeek').textContent = money(sum(wk, total)); $('#hWeekJobs').textContent = wk.length + (wk.length === 1 ? ' job' : ' jobs');
  $('#hMonth').textContent = money(sum(mo, total)); $('#hMonthJobs').textContent = mo.length + (mo.length === 1 ? ' job' : ' jobs');
  $('#saveCard').innerHTML = savingsSummary();
  const due = S.clients.filter(c => c.plan).map(c => [c, clientStats(c)]).filter(([, st]) => st.due).sort((a, b) => a[1].next.localeCompare(b[1].next));
  $('#dueCard').hidden = !due.length;
  if (due.length) $('#dueCard').innerHTML = `<h3 style="margin:0">Due for a visit</h3><div class="duelist">${due.slice(0, 4).map(([c, st]) => `<button class="job" data-client="${esc(c.id)}"><b>${esc(c.name)}</b><span class="amt"><span class="badge due">Due</span></span><span class="sub">${esc(dueText(st))}${c.phone ? ' · ' + esc(c.phone) : ''}</span></button>`).join('')}</div>`;
  const recent = sortedJobs().slice(0, 6);
  $('#recent').innerHTML = recent.length ? recent.map(jobRow).join('') : `<div class="empty">No jobs yet. Tap <b>Log a finished job</b> after your next detail.</div>`;
  const nudge = $('#backupNudge');
  const days = S.settings.lastBackup ? Math.floor((Date.now() - new Date(S.settings.lastBackup)) / 864e5) : null;
  if (S.jobs.length >= 3 && (days === null || days >= 7)) {
    nudge.hidden = false;
    nudge.innerHTML = `<b>${days === null ? 'No backup saved yet.' : 'Last backup was ' + days + ' days ago.'}</b> <span class="muted">If this phone is lost or reset, a backup file keeps your jobs.</span><div class="btnrow"><button data-act="exportJson">Save a backup now</button></div>`;
  } else nudge.hidden = true;
}

function savingsSummary() {
  const key = ymd(new Date()).slice(0, 7), goal = S.settings.goal || 0, got = savedInMonth(key);
  const pct = goal ? Math.min(100, got / goal * 100) : 0;
  const n = new Date(), dim = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(), left = dim - n.getDate();
  let line;
  if (!goal) line = 'Set a monthly goal under More.';
  else if (got >= goal) line = 'Goal reached for ' + monthName(key, true) + '. Nice work.';
  else line = money(goal - got) + ' to go, with ' + left + (left === 1 ? ' day' : ' days') + ' left this month.';
  return `<div class="save-top"><h3 style="margin:0">Savings this month</h3><strong>${money(got)} <span class="muted" style="font-size:16px;font-weight:600">of ${money(goal)}</span></strong></div>
    <div class="progress" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <div class="muted">${esc(line)}</div>`;
}

function renderJobs() {
  const q = $('#search').value.trim().toLowerCase();
  let list = sortedJobs();
  if (q) list = list.filter(j => [j.client, j.vehicle, jobService(j), j.notes, j.method, (j.addons || []).map(a => a.name).join(' '), sizeName(j.size)].join(' ').toLowerCase().includes(q));
  if (!list.length) { $('#jobList').innerHTML = `<div class="empty">${q ? 'No jobs match that search.' : 'Jobs you log show up here, grouped by month.'}</div>`; return; }
  const groups = {};
  list.forEach(j => (groups[monthKey(j.date)] ||= []).push(j));
  $('#jobList').innerHTML = Object.keys(groups).map(k => `<div class="month-h">${esc(monthName(k))}<span>${money(sum(groups[k], total))} · ${groups[k].length}</span></div><div class="list">${groups[k].map(jobRow).join('')}</div>`).join('');
}

function renderClients() {
  const q = norm($('#clientSearch').value);
  let list = S.clients.map(c => [c, clientStats(c)]);
  if (q) list = list.filter(([c]) => norm([c.name, c.phone, c.email, c.area, c.notes, c.vehicles.map(v => v.desc).join(' ')].join(' ')).includes(q));
  list.sort((a, b) => (b[1].due - a[1].due) || (b[1].last || '').localeCompare(a[1].last || '') || a[0].name.localeCompare(b[0].name));
  if (!list.length) { $('#clientList').innerHTML = `<div class="empty">${q ? 'No clients match that search.' : 'Clients show up here when you log a job with their name, or tap Add.'}</div>`; return; }
  $('#clientList').innerHTML = `<div class="list" style="margin-top:8px">${list.map(([c, st]) => {
    const bits = [st.js.length + (st.js.length === 1 ? ' job' : ' jobs'), st.last ? 'last ' + shortDate(st.last) : 'no jobs yet', c.vehicles[0] ? c.vehicles[0].desc : ''].filter(Boolean);
    const badge = st.due ? '<span class="badge due">Due</span>' : c.plan ? `<span class="badge">${c.plan === '14' ? '2 wk' : 'Monthly'}</span>` : '';
    return `<button class="job" data-client="${esc(c.id)}"><b>${esc(c.name)}${badge}</b><span class="amt">${money(st.spent)}</span><span class="sub">${esc(bits.join(' · '))}</span></button>`;
  }).join('')}</div>`;
}

function renderMoney() {
  document.querySelectorAll('#periodSeg button').forEach(b => b.classList.toggle('on', b.dataset.p === period));
  const rows = [];
  if (period === 'week') {
    for (let i = -7; i <= 0; i++) { const [a, b] = weekRange(i); const js = jobsBetween(a, b); rows.push({ label: a.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), v: sum(js, total), now: i === 0 }); }
    $('#barsTitle').textContent = 'Last 8 weeks (week starting)';
  } else {
    for (let i = -5; i <= 0; i++) { const [a, b] = monthRange(i); const js = jobsBetween(a, b); rows.push({ label: a.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }), v: sum(js, total), now: i === 0 }); }
    $('#barsTitle').textContent = 'Last 6 months';
  }
  const max = Math.max(1, ...rows.map(r => r.v));
  $('#bars').innerHTML = rows.map(r => `<div class="bar${r.now ? ' now' : ''}"><span>${esc(r.label)}</span><div class="track"><div class="fill" style="width:${r.v / max * 100}%"></div></div><span class="v">${money(r.v)}</span></div>`).join('');

  const [a, b] = period === 'week' ? weekRange() : monthRange();
  const js = jobsBetween(a, b);
  const earned = sum(js, total), tips = sum(js, j => j.tip || 0);
  const by = (f) => { const m = {}; js.forEach(j => { const k = f(j) || 'Not set'; m[k] = r2((m[k] || 0) + total(j)); }); return Object.entries(m).sort((x, y) => y[1] - x[1]); };
  const list = arr => arr.length ? `<div class="rows">${arr.map(([k, v]) => `<div><span>${esc(k)}</span><span>${money(v)}</span></div>`).join('')}</div>` : '<p class="muted">Nothing logged yet.</p>';
  $('#breakdown').innerHTML = `<h3>${period === 'week' ? 'This week' : 'This month'}</h3>
    <div class="kv"><div><small>Earned</small><b>${money(earned)}</b></div><div><small>Jobs</small><b>${js.length}</b></div>
    <div><small>Per job</small><b>${money(js.length ? earned / js.length : 0)}</b></div><div><small>Tips</small><b>${money(tips)}</b></div></div>
    <h3 class="sp">By service</h3>${list(by(jobService))}<h3 class="sp">By how they paid</h3>${list(by(j => j.method))}`;

  const key = ymd(new Date()).slice(0, 7);
  const entries = [
    ...S.jobs.filter(j => j.saved > 0).map(j => ({ date: j.date, amount: j.saved, label: 'From ' + (j.client || 'a job'), job: j.id })),
    ...S.savings.map(s => ({ date: s.date, amount: s.amount, label: s.note || 'Set aside', save: s.id }))
  ].sort((x, y) => y.date.localeCompare(x.date));
  const months = [];
  for (let i = -5; i <= 0; i++) { const [m] = monthRange(i); const k = ymd(m).slice(0, 7); months.push([k, savedInMonth(k)]); }
  const allTime = sum(entries, e => e.amount);
  $('#savingsBlock').innerHTML = savingsSummary() + `
    <div class="kv" style="margin-top:14px"><div><small>Saved so far, all time</small><b>${money(allTime)}</b></div><div><small>Goal per month</small><b>${money(S.settings.goal || 0)}</b></div></div>
    <div class="rows">${months.map(([k, v]) => `<div><span>${esc(monthName(k, false))}</span><span>${money(v)}${S.settings.goal ? (v >= S.settings.goal ? ' ✓' : '') : ''}</span></div>`).reverse().join('')}</div>
    <div class="btnrow"><button data-act="newSaving">Add money set aside</button></div>
    ${entries.length ? `<h3 class="sp">Recent entries</h3><div class="list">${entries.slice(0, 12).map(e => `<button class="job" ${e.job ? `data-job="${esc(e.job)}"` : `data-save="${esc(e.save)}"`}><b>${esc(e.label)}</b><span class="amt">${money(e.amount)}</span><span class="sub">${esc(shortDate(e.date))}</span></button>`).join('')}</div>` : ''}`;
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
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  $('#installCard').innerHTML = standalone ? `<h3>Installed on this phone</h3><p class="muted" style="margin:0">It opens from your home screen and works with no signal.</p>` :
    `<h3>Put it on your home screen</h3>${ios ? `<ol class="steps"><li>In Safari, tap the Share button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Home Base from the new icon, and log jobs there from now on.</li></ol>` :
      `<ol class="steps"><li>In Chrome, tap the ⋮ menu.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open Home Base from the new icon, and log jobs there from now on.</li></ol>`}
      <p class="muted small">The home screen app keeps its own copy of your data, separate from the browser tab.</p>`;
  storageInfo();
}
async function storageInfo() {
  let t = `${S.jobs.length} jobs, ${S.clients.length} clients and ${S.savings.length} savings entries, saved on this phone only.`;
  try { if (navigator.storage && navigator.storage.persisted && await navigator.storage.persisted()) t += ' The phone has marked this storage as kept.'; } catch (e) {}
  $('#storageInfo').textContent = t;
}

function render() {
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== 'v-' + view);
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === view));
  $('#viewName').textContent = { home: 'Home base', jobs: 'Jobs', clients: 'Clients', money: 'Money', more: 'More' }[view];
  ({ home: renderHome, jobs: renderJobs, clients: renderClients, money: renderMoney, more: renderMore })[view]();
}
function route() { const h = location.hash.slice(1); view = VIEWS.includes(h) ? h : 'home'; render(); window.scrollTo(0, 0); }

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
  editingJob = j || null;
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
  const oneCar = !j && forClient && forClient.vehicles.length === 1 ? forClient.vehicles[0] : null;
  form = { size: j ? j.size || 'sedan' : oneCar && oneCar.size ? oneCar.size : 'sedan', addons: j ? (j.addons || []).map(a => a.id) : [], method: j ? j.method || '' : '', amountTouched: !!j };
  $('#sheetTitle').textContent = j ? 'Edit job' : 'Log a job';
  $('#delJob').hidden = !j;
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
  const c = ensureClient(j.client, j.vehicle, j.size);
  if (c) { j.clientId = c.id; j.client = c.name; }
  if (old) S.jobs[S.jobs.findIndex(x => x.id === old.id)] = j; else S.jobs.push(j);
  persist(); closeSheet(); render();
  toast(old ? 'Job updated' : 'Job saved: ' + money(total(j)));
  askPersist();
}
function deleteJob() {
  const j = editingJob; if (!j) return;
  S.jobs = S.jobs.filter(x => x.id !== j.id); persist(); closeSheet(); render();
  toast('Job deleted', 'Undo', () => { S.jobs.push(j); persist(); render(); });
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
  if (editingSave) S.savings[S.savings.findIndex(x => x.id === s.id)] = s; else S.savings.push(s);
  persist(); closeSheet(); render(); toast('Added ' + money(amt) + ' to savings');
}
function deleteSaving() {
  const s = editingSave; if (!s) return;
  S.savings = S.savings.filter(x => x.id !== s.id); persist(); closeSheet(); render();
  toast('Entry deleted', 'Undo', () => { S.savings.push(s); persist(); render(); });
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
    const acts = [c.phone && `<a href="${esc(telHref(c.phone))}">Call</a>`, c.phone && `<a href="${esc(smsHref(c.phone))}">Text</a>`, c.email && `<a href="mailto:${esc(c.email)}">Email</a>`, `<button type="button" class="alt" data-act="jobForClient">Log a job</button>`].filter(Boolean).join('');
    $('#clientTop').innerHTML = `<div class="stats4"><div><small>Spent</small><b>${money(st.spent)}</b></div><div><small>Jobs</small><b>${st.js.length}</b></div><div><small>Last visit</small><b>${st.last ? esc(parse(st.last).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) : 'None'}</b></div><div><small>Per job</small><b>${money(st.js.length ? st.spent / st.js.length : 0)}</b></div></div>
      ${st.next ? `<p class="${st.due ? '' : 'muted'}" style="margin:10px 0 0"><span class="badge${st.due ? ' due' : ''}" style="margin:0 6px 0 0">${st.due ? 'Due' : 'Plan'}</span>${esc(dueText(st))}</p>` : ''}
      <div class="actions">${acts}</div>`;
    $('#clientJobs').innerHTML = st.js.length ? `<h3 class="sp">Jobs</h3><div class="list">${st.js.map(jobRow).join('')}</div>` : '';
  } else { $('#clientTop').innerHTML = ''; $('#clientJobs').innerHTML = ''; }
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
async function exportJson() {
  const ok = await giveFile('home-base-backup-' + stamp() + '.json', JSON.stringify({ app: 'spring-cleaning-home-base', exportedAt: now(), ...S }, null, 1), 'application/json');
  if (ok) { S.settings.lastBackup = now(); persist(); render(); toast('Backup file ready. Keep it in Files or iCloud Drive.'); }
}
function exportCsv() {
  const head = ['Date', 'Client', 'Vehicle', 'Size', 'Service', 'Add-ons', 'Amount', 'Tip', 'Total', 'Paid by', 'To savings', 'Notes'];
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = sortedJobs().reverse().map(j => [j.date, j.client, j.vehicle, sizeName(j.size), jobService(j), (j.addons || []).map(a => a.name).join('; '), j.amount, j.tip, total(j), j.method, j.saved, j.notes]);
  giveFile('home-base-jobs-' + stamp() + '.csv', [head, ...rows].map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
function exportClientsCsv() {
  const head = ['Name', 'Phone', 'Email', 'Area', 'Plan', 'Cars', 'Jobs', 'Spent', 'Last visit', 'Notes'];
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [...S.clients].sort((a, b) => a.name.localeCompare(b.name)).map(c => { const st = clientStats(c); return [c.name, c.phone, c.email, c.area, c.plan === '14' ? 'Every 2 weeks' : c.plan === '30' ? 'Monthly' : '', c.vehicles.map(v => v.desc).join('; '), st.js.length, st.spent, st.last || '', c.notes]; });
  giveFile('home-base-clients-' + stamp() + '.csv', [head, ...rows].map(r => r.map(q).join(',')).join('\n'), 'text/csv');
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
  const empty = !S.jobs.length && !S.savings.length && !S.clients.length;
  const cleanClient = x => x && typeof x.id === 'string' && typeof x.name === 'string';
  const [clients, ac] = mergeList(S.clients, (data.clients || []).filter(cleanClient));
  S.clients = clients.map(c => ({ ...c, vehicles: Array.isArray(c.vehicles) ? c.vehicles : [] }));
  const [jobs, aj] = mergeList(S.jobs, data.jobs.filter(clean));
  const [savings, as] = mergeList(S.savings, (data.savings || []).filter(clean));
  S.jobs = jobs; S.savings = savings; migrate(S);
  if (empty) { const st = data.settings; S.settings = { ...S.settings, goal: Number(st.goal) || S.settings.goal, weekStart: st.weekStart === 0 ? 0 : 1, services: Array.isArray(st.services) && st.services.length ? st.services : S.settings.services, addons: Array.isArray(st.addons) ? st.addons : S.settings.addons }; }
  persist(); render(); toast(`Restored ${aj} ${aj === 1 ? 'job' : 'jobs'}, ${ac} ${ac === 1 ? 'client' : 'clients'} and ${as} savings ${as === 1 ? 'entry' : 'entries'}.`);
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

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act],[data-job],[data-save],[data-client],[data-car],[data-size],[data-addon-chip],[data-method],[data-p]');
  if (!t) return;
  if (t.dataset.job) { openJob(S.jobs.find(j => j.id === t.dataset.job)); return; }
  if (t.dataset.client) { openClient(clientById(t.dataset.client)); return; }
  if (t.dataset.car) { const c = clientByName(F().client.value), v = c && c.vehicles.find(x => x.id === t.dataset.car); if (v) { F().vehicle.value = v.desc; if (v.size) form.size = v.size; refreshSheet(); } return; }
  if (t.dataset.save) { openSaving(S.savings.find(s => s.id === t.dataset.save)); return; }
  if (t.dataset.size) { form.size = t.dataset.size; refreshSheet(); return; }
  if (t.dataset.addonChip) { const id = t.dataset.addonChip; form.addons = form.addons.includes(id) ? form.addons.filter(x => x !== id) : [...form.addons, id]; refreshSheet(); return; }
  if (t.dataset.method) { form.method = form.method === t.dataset.method ? '' : t.dataset.method; refreshSheet(); return; }
  if (t.dataset.p) { period = t.dataset.p; renderMoney(); return; }
  const act = t.dataset.act;
  if (act === 'newJob') openJob();
  else if (act === 'closeSheet') closeSheet();
  else if (act === 'deleteJob') { if (await confirmBox('Delete this job?', 'Delete')) deleteJob(); }
  else if (act === 'useSuggest') { const sg = suggested(); if (sg) { F().amount.value = sg.total; form.amountTouched = false; refreshSheet(); } }
  else if (act === 'save20' || act === 'save30') { const f = F(); const base = num(f.amount.value) + num(f.tip.value); f.saved.value = base ? r2(base * (act === 'save20' ? .2 : .3)) : ''; }
  else if (act === 'newSaving') openSaving();
  else if (act === 'newClient') openClient();
  else if (act === 'jobForClient') { const c = editingClient; closeSheet(); openJob(null, c); }
  else if (act === 'addCar') { cars.push({ id: uid(), desc: '', size: '' }); carRows(); const ins = $('#carRows').querySelectorAll('input'); ins[ins.length - 1].focus(); }
  else if (act === 'delCar') { const id = t.closest('[data-carrow]').dataset.carrow; cars = cars.filter(v => v.id !== id); carRows(); }
  else if (act === 'deleteClient') { if (await confirmBox('Delete this client? Their jobs stay in your records.', 'Delete')) deleteClient(); }
  else if (act === 'exportClientsCsv') exportClientsCsv();
  else if (act === 'deleteSaving') { if (await confirmBox('Delete this savings entry?', 'Delete')) deleteSaving(); }
  else if (act === 'exportJson') exportJson();
  else if (act === 'exportCsv') exportCsv();
  else if (act === 'addService') { S.settings.services.push({ id: uid(), name: 'New service', prices: { sedan: null, two: null, three: null } }); persist(); renderMore(); }
  else if (act === 'addAddon') { S.settings.addons.push({ id: uid(), name: 'New add-on', price: 0 }); persist(); renderMore(); }
  else if (act === 'delService') { const id = t.closest('[data-svc]').dataset.svc; if (S.settings.services.length > 1) { S.settings.services = S.settings.services.filter(s => s.id !== id); persist(); renderMore(); } }
  else if (act === 'delAddon') { const id = t.closest('[data-addon]').dataset.addon; S.settings.addons = S.settings.addons.filter(a => a.id !== id); persist(); renderMore(); }
  else if (act === 'eraseAll') {
    if (await confirmBox('Erase every job, savings entry and price on this phone? Save a backup first if you might want them.', 'Erase')) {
      S = freshState(); persist(); render(); toast('Everything on this phone was erased.');
    }
  }
});
$('#jobForm').addEventListener('submit', saveJob);
$('#saveForm').addEventListener('submit', saveSaving);
$('#clientForm').addEventListener('submit', saveClient);
$('#carRows').addEventListener('input', e => { const row = e.target.closest('[data-carrow]'); const v = row && cars.find(x => x.id === row.dataset.carrow); if (v) v[e.target.dataset.cf] = e.target.value; });
$('#carRows').addEventListener('change', e => { const row = e.target.closest('[data-carrow]'); const v = row && cars.find(x => x.id === row.dataset.carrow); if (v) v[e.target.dataset.cf] = e.target.value; });
$('#jobForm').elements.client.addEventListener('input', refreshCars);
$('#clientSearch').addEventListener('input', renderClients);
$('#serviceSel').addEventListener('change', refreshSheet);
$('#jobForm').elements.amount.addEventListener('input', () => { if (!form.amountTouched) { form.amountTouched = true; refreshSheet(); } });
$('#search').addEventListener('input', renderJobs);
$('#priceEditor').addEventListener('input', onPriceInput);
$('#addonEditor').addEventListener('input', onPriceInput);
$('#goalInput').addEventListener('input', e => { S.settings.goal = num(e.target.value); persist(); });
$('#weekStart').addEventListener('change', e => { S.settings.weekStart = Number(e.target.value); persist(); });
$('#importFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target === s) closeSheet(); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#confirm').hidden) $('#confirmNo').click(); else closeSheet(); } });
window.addEventListener('hashchange', route);
const net = () => { $('#netPill').hidden = navigator.onLine; };
window.addEventListener('online', net); window.addEventListener('offline', net);

let asked = false;
async function askPersist() {
  if (asked) return; asked = true;
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
}

/* ---------- start ---------- */
let inFrame = false;
try { inFrame = window.top !== window; } catch (e) { inFrame = true; }
(async () => {
  const saved = await load();
  S = migrate(saved && saved.settings ? saved : freshState());
  if (!saved || saved.v !== 2) persist();
  const top = $('.top'), setTop = () => document.documentElement.style.setProperty('--toph', top.offsetHeight + 'px');
  setTop(); if ('ResizeObserver' in window) new ResizeObserver(setTop).observe(top);
  net(); route();
  if (inFrame) $('#previewBanner').hidden = false;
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
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
    } catch (e) {}
  }
})();
}
