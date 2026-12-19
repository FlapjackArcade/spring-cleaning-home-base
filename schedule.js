/* Home Base · schedule-only summary (draft for review, Dec 19 2026).
   Builds a Flapjack Handoff 1 "homebase.schedule" file that Morning Prep can read instead of a whole backup.
   What goes out: each service's average minutes and job count, and each upcoming booked job's date, start
   time, service name (from your service list only) and a matching code. What stays in Home Base: client
   names, phones, emails, addresses, cars, sizes, prices, add-ons, notes, photos, invoices, money and savings.
   The projection matches Morning Prep 0.5.2's homebase.js parse(), so the matching codes are the same ones
   Morning Prep already makes from a full backup. This file only reads the saved state; it stores and sends nothing. */
(function (root) {
  'use strict';
  const KIND = 'homebase.schedule', KIND_VERSION = 1, APP = 'homebase';
  const UNKNOWN = 'Unspecified service';
  const MAX_BOOKINGS = 1000, MAX_STATS = 1000;
  const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const key = s => s.trim().toLowerCase();
  const isDay = s => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s < '1900-01-01' || s > '2200-12-31') return false;
    const t = Date.parse(s + 'T00:00:00Z');
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
  };
  const isClock = s => typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
  const validMinutes = n => Number.isInteger(n) && n > 0 && n <= 960;

  // Same rule as Morning Prep: a label may only come from the service list, and it must look like a name,
  // not a link, a phone number or an account number.
  function label(s) {
    if (typeof s !== 'string' || s.length > 90) return '';
    const text = s.normalize('NFKC').trim().replace(/ +/g, ' ');
    if (text.length > 90 || !/\p{L}/u.test(text) ||
        !/^[\p{L}\p{M}\p{Nd} ()'’&+,\-–./]+$/u.test(text) ||
        /\b(?:https?|www)\b|\.\p{L}{2,}\b/iu.test(text) ||
        (text.match(/\p{Nd}/gu) || []).length >= 5) return '';
    return text;
  }
  // FNV-1a 64-bit of the private booking ID, identical to Morning Prep's token(). The raw ID never leaves.
  function token(raw) {
    let hash = 0xcbf29ce484222325n;
    for (let i = 0; i < raw.length; i++) hash = BigInt.asUintN(64, (hash ^ BigInt(raw.charCodeAt(i))) * 0x100000001b3n);
    return 'hb_' + hash.toString(16).padStart(16, '0');
  }
  function refuse(message) { const e = new Error(message); e.code = 'schedule-refused'; throw e; }

  /* state: Home Base's saved state (S). opts.today: 'YYYY-MM-DD' on this phone. opts.now: ms, for createdAt.
     Returns {envelope, text, counts}. Throws with a plain message when it can't make a safe file. */
  function build(state, opts) {
    const o = opts || {};
    if (!object(state) || !object(state.settings) || !Array.isArray(state.jobs) || !Array.isArray(state.bookings))
      refuse('Home Base data looks incomplete. Save a full backup first, then try again.');
    const today = o.today;
    if (!isDay(today)) refuse('Check this phone\'s date, then try again.');
    const services = Array.isArray(state.settings.services) ? state.settings.services : [];

    const catalog = new Map(), names = new Map();
    for (const svc of services) {
      if (!object(svc) || typeof svc.id !== 'string') continue;
      const name = label(svc.name);
      if (!name || key(name) === key(UNKNOWN)) { catalog.set(svc.id, UNKNOWN); continue; }
      if (names.has(key(name))) refuse('Two services are both called "' + name + '". Rename one under More, then try again.');
      names.set(key(name), name);
      catalog.set(svc.id, name);
    }
    const serviceFor = row => catalog.get(row.serviceId) || names.get(key(label(row.serviceName))) || UNKNOWN;

    const sums = new Map();
    for (const job of state.jobs) {
      if (!object(job) || !isDay(job.date) || job.date > today || job.minutes == null || job.minutes === '') continue;
      if (!(typeof job.minutes === 'number' || (typeof job.minutes === 'string' && /^-?\d+(\.\d+)?$/.test(job.minutes)))) continue;
      const duration = Math.round(Number(job.minutes)), service = serviceFor(job);
      if (!validMinutes(duration) || service === UNKNOWN) continue;
      const sum = sums.get(service) || { total: 0, count: 0 };
      sum.total += duration; sum.count++;
      sums.set(service, sum);
    }
    const stats = Array.from(sums, ([service, { total, count }]) => ({ service, minutes: Math.round(total / count), count }));
    if (stats.length > MAX_STATS) refuse('More than 1,000 services. Trim the service list first.');

    const bookings = [], seen = new Set();
    let noTime = 0, skipped = 0;
    for (const b of state.bookings) {
      if (!object(b) || b.status !== 'booked') continue;
      if (typeof b.id !== 'string' || !b.id || !isDay(b.date)) { skipped++; continue; }
      if (b.date < today) continue;
      const id = token(b.id);
      if (seen.has(id)) { skipped++; continue; }
      seen.add(id);
      const raw = typeof b.time === 'string' ? b.time.trim() : '';
      const time = isClock(raw) ? raw : '';
      if (!time) noTime++;
      bookings.push({ id, date: b.date, time, service: serviceFor(b) });
    }
    if (bookings.length > MAX_BOOKINGS) refuse('More than 1,000 upcoming bookings. Mark old ones done or cancelled first.');
    bookings.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id));

    const now = Number.isFinite(o.now) ? o.now : Date.now();
    const envelope = {
      format: 'flapjack-handoff', formatVersion: 1, kind: KIND, kindVersion: KIND_VERSION,
      source: { app: APP, version: String(o.version || '') },
      createdAt: new Date(now).toISOString(),
      data: { stats, bookings }
    };
    if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}(?:-[0-9A-Za-z][0-9A-Za-z.-]{0,30})?$/.test(envelope.source.version)) refuse('Home Base version is missing.');
    return { envelope, text: JSON.stringify(envelope, null, 1), counts: { bookings: bookings.length, services: stats.length, noTime, skipped } };
  }

  const api = Object.freeze({ build, token, label, KIND, KIND_VERSION });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HBSchedule = api;
})(typeof window !== 'undefined' ? window : globalThis);
