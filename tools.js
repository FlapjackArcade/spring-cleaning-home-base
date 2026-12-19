/* Home Base 1.17 · the math behind Towels, Pickup check and Worth owning?
   Pure functions with no storage, screen or network, so they can be checked on their own (Node or the page).
   Towel counts are whole towels, times are minutes after midnight, money is whole cents. */
(function (root) {
  'use strict';
  const whole = (n, max = 9999) => { const x = Math.round(Number(n)); return Number.isFinite(x) && x > 0 ? Math.min(x, max) : 0; };
  const cents = n => { const x = Math.round(Number(n) * 100); return Number.isFinite(x) && x > 0 ? Math.min(x, 99999999) : 0; };

  /* ---------- towels: one pile per color ----------
     A pile is { id, name, swatch, clean, used, fallback, per: { serviceId: count } }. */
  function perJob(pile, serviceId) {
    const p = pile && pile.per && Object.prototype.hasOwnProperty.call(pile.per, serviceId) ? pile.per[serviceId] : null;
    return p === null || p === undefined || p === '' ? whole(pile && pile.fallback, 99) : whole(p, 99);
  }
  /* jobs: the upcoming bookings in order, each { serviceId }. perLoad: towels in one wash. */
  function towelPlan(piles, jobs, perLoad) {
    const load = whole(perLoad, 200) || 1;
    return (piles || []).map(p => {
      const clean = whole(p.clean), used = whole(p.used);
      let need = 0, firstShort = -1;
      (jobs || []).forEach((j, i) => { need += perJob(p, j.serviceId); if (firstShort < 0 && need > clean) firstShort = i; });
      const missing = Math.max(0, need - clean);
      return { id: p.id, need, clean, used, missing, loads: Math.ceil(Math.min(missing, used) / load), gap: Math.max(0, missing - used), spare: Math.max(0, clean - need), firstShort, nextWash: Math.min(load, used) };
    });
  }
  /* What finishing one job takes from each pile. Never more than the clean pile holds. */
  function takeForJob(piles, serviceId) {
    const took = {}, short = {};
    (piles || []).forEach(p => {
      const want = perJob(p, serviceId), have = whole(p.clean), n = Math.min(want, have);
      if (n) took[p.id] = n;
      if (want > n) short[p.id] = want - n;
    });
    return { took, short };
  }

  /* ---------- pickup check ----------
     nowMin: minutes after midnight now. readyBy: 'HH:MM' agreed pickup. tomorrow: pickup is the next day.
     steps: [{ mins, done }]. handoff: minutes to walk the client through and hand back the keys. */
  const toMin = t => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  function pickupPlan({ nowMin, readyBy, tomorrow, steps, handoff }) {
    const target = toMin(readyBy);
    if (!Number.isFinite(nowMin) || target === null) return null;
    const left = (steps || []).filter(s => !s.done).reduce((n, s) => n + whole(s.mins, 600), 0);
    const ready = nowMin + left + whole(handoff, 120);
    return { left, ready, slack: target + (tomorrow ? 1440 : 0) - ready };
  }
  /* 'HH:MM' for any minute count, and whether it falls on a later day than now */
  const clockOf = m => { const d = ((m % 1440) + 1440) % 1440; return String(Math.floor(d / 60)).padStart(2, '0') + ':' + String(d % 60).padStart(2, '0'); };

  /* ---------- worth owning? ----------
     Dollar inputs become cents here. tripMiles × tripRate is the rental pickup drive at the rental rate. */
  function ownCosts(v) {
    const fixed = cents(v.buy) + cents(v.extras), own = cents(v.upkeep);
    const drive = cents(whole(Number(v.tripMiles) * 10, 99999) / 10 * (Number(v.tripRate) || 0));
    const rent = cents(v.rent) + cents(v.tripOther) + drive;
    const jobs = whole(v.jobs) || 1, borrow = cents(v.borrow);
    const cross = rent > own ? Math.max(1, Math.ceil(fixed / (rent - own))) : null;
    return { fixed, own, rent, drive, jobs, cross, ownTotal: fixed + own * jobs, rentTotal: rent * jobs, borrowTotal: borrow * jobs };
  }

  const api = Object.freeze({ perJob, towelPlan, takeForJob, pickupPlan, toMin, clockOf, ownCosts, whole, cents });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HBTools = api;
})(typeof window !== 'undefined' ? window : globalThis);
