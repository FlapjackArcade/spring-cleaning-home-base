/* Home Base 1.18 · Running low and the supplies file for Basket
   Pure functions with no storage, screen or network, so they can be checked on their own (Node or the page).
   The file follows contract B (homebase.supplies) in Flapjack round 2, written with handoff-round2.js. */
(function (root) {
  'use strict';
  const r1 = n => Math.round(n * 10) / 10;
  const whole = (n, max = 9999) => { const x = Math.round(Number(n)); return Number.isFinite(x) && x > 0 ? Math.min(x, max) : 0; };
  const num = n => { const x = Number(n); return Number.isFinite(x) && x > 0 ? x : 0; };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const oneLine = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
  /* a key that never changes when the thing is renamed: the catalog key, or the record's own id */
  const keyOf = (prefix, id) => (prefix + String(id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '')).slice(0, 64);
  const supKey = s => s.key && /^[a-z0-9_-]{1,64}$/.test(s.key) ? s.key : keyOf('sup-', s.id);
  const towelKey = p => keyOf('towel-', p.id);

  /* A supply is low when you own it, it has a low mark, and what's left is at or under the mark.
     Ounces and pieces both count. A low mark of 0 means no mark. */
  const supplyLow = s => !!s && s.own !== false && num(s.low) > 0 && num(s.have) <= num(s.low);
  /* A towel color is low when its clean pile is at or under the color's own low mark.
     No mark (null or missing) means never low. */
  const pileMark = p => p && p.low !== null && p.low !== undefined && p.low !== '' && Number.isFinite(Number(p.low)) && Number(p.low) >= 0 ? Math.min(9999, Math.round(Number(p.low))) : null;
  const pileLow = p => { const m = pileMark(p); return m !== null && whole(p.clean) <= m; };

  /* how many to buy, the full amount wanted now (re-sending it never means buy twice) */
  function supplyNeed(s, weekUse) {
    const have = num(s.have), low = num(s.low), size = num(s.size), week = num(weekUse);
    if (s.unit === 'oz') {
      if (!size) return 1;
      return clamp(Math.ceil(Math.max(size, week + low - have) / size), 1, 99);
    }
    const target = size > have ? size : low + 1;
    return clamp(Math.ceil(target - have + week), 1, 99);
  }
  /* "32 oz" or "1 gal": a size per bottle Basket can show. Pieces have no size. */
  function sizeText(s) {
    if (s.unit !== 'oz') return '';
    const size = num(s.size); if (!size) return '';
    if (size >= 128 && size % 128 === 0) return size / 128 + ' gal';
    return r1(size) + ' oz';
  }

  /* Everything at or under its low mark.
     opts: supplies, piles, weekUse { supplyId: amount the next 7 days take },
     picks { catalogKey: product name }, swatchName { swatch: color name }.
     Each row: { from, id, key, name, level, need, amount, note, buy, wash, have, used }. */
  function lowList(opts) {
    const o = opts || {}, out = [], weekUse = o.weekUse || {}, picks = o.picks || {}, sw = o.swatchName || {};
    (o.supplies || []).filter(supplyLow).forEach(s => {
      const pick = s.key && picks[s.key];
      out.push({ from: 'supply', id: s.id, key: supKey(s), name: oneLine(s.name, 80) || 'Supply', level: num(s.have) > 0 ? 'low' : 'out',
        need: supplyNeed(s, weekUse[s.id]), amount: sizeText(s), note: pick ? oneLine('Pick: ' + pick, 60) : '', buy: true, wash: false, have: num(s.have) });
    });
    (o.piles || []).filter(pileLow).forEach(p => {
      const mark = pileMark(p), clean = whole(p.clean), used = whole(p.used), total = clean + used;
      /* washing brings back what's in the used pile, so buy only when even the washed towels leave it at the mark.
         Towels get washed again during a week, so the week ahead doesn't add to what to buy. */
      const buy = total <= mark;
      const nm = oneLine(p.name, 60) || 'Towels', name = /towel/i.test(nm) ? nm : nm + ' towels';
      out.push({ from: 'towel', id: p.id, key: towelKey(p), name: oneLine(name, 80), level: total ? 'low' : 'out',
        need: buy ? clamp(mark + 1 - total, 1, 99) : 0, amount: '', note: sw[p.swatch] ? oneLine(sw[p.swatch] + ' microfiber', 60) : '',
        buy, wash: !buy || used > 0, have: clean, used });
    });
    /* out first, then the rest in name order; one entry per key */
    const seen = new Set();
    return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'out' ? -1 : 1) || a.name.localeCompare(b.name))
      .filter(x => !seen.has(x.key) && seen.add(x.key));
  }

  /* contract B items, only what's to buy, at most 100 */
  function fileItems(list) {
    return (list || []).filter(x => x.buy && x.need >= 1).slice(0, 100).map(x => {
      const it = { key: x.key, name: x.name, need: clamp(Math.round(x.need), 1, 99) };
      if (x.amount) it.amount = x.amount;
      it.level = x.level === 'out' ? 'out' : 'low';
      if (x.note) it.note = x.note;
      return it;
    });
  }
  const newId = () => 'hs_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  /* the file's text, compact JSON. lite is FlapjackHandoffLite. Throws { code: 'supplies-empty' } with nothing to buy. */
  function buildFile(list, { lite, version, asOf, createdAt, id } = {}) {
    if (!lite) throw Object.assign(new Error('The supplies file needs the latest app files.'), { code: 'supplies-missing' });
    const items = fileItems(list);
    if (!items.length) throw Object.assign(new Error('Nothing on Running low needs buying right now.'), { code: 'supplies-empty' });
    const env = lite.wrap({ kind: 'homebase.supplies', app: 'home-base', appVersion: String(version || '0'), id: id || newId(),
      createdAt: createdAt || new Date().toISOString(), data: { asOf, items } });
    return { text: lite.stringify(env), items, id: env.id };
  }

  const api = Object.freeze({ supplyLow, pileLow, pileMark, supplyNeed, sizeText, lowList, fileItems, buildFile, supKey, towelKey });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HBSupplies = api;
})(typeof window !== 'undefined' ? window : globalThis);
