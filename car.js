/* Spring Cleaning home base: the car checklist drawings (3D car, flat unfolded layout, inside view).
   Each part has a fixed id, so a checklist is just { partId: 'gold' | 'green' } and can later be shown read-only anywhere. */
(function () {
  const PARTS = [
    ['bumper_f', 'Front bumper', 'Front bumper'], ['hood', 'Hood', 'Hood'], ['windshield', 'Windshield', 'Windshield'],
    ['roof', 'Roof', 'Roof'], ['rear_glass', 'Back window', 'Back glass'], ['trunk', 'Trunk or hatch', 'Trunk'], ['bumper_r', 'Rear bumper', 'Rear bumper'],
    ['d_fender', 'Driver front fender', 'Fender'], ['d_door_f', 'Driver front door', 'Front door'], ['d_door_r', 'Driver back door', 'Back door'],
    ['d_quarter', 'Driver back quarter', 'Quarter'], ['d_glass', 'Driver side windows', 'Windows'],
    ['p_fender', 'Passenger front fender', 'Fender'], ['p_door_f', 'Passenger front door', 'Front door'], ['p_door_r', 'Passenger back door', 'Back door'],
    ['p_quarter', 'Passenger back quarter', 'Quarter'], ['p_glass', 'Passenger side windows', 'Windows'],
    ['wheel_df', 'Driver front wheel', 'Wheel'], ['wheel_dr', 'Driver back wheel', 'Wheel'],
    ['wheel_pf', 'Passenger front wheel', 'Wheel'], ['wheel_pr', 'Passenger back wheel', 'Wheel'],
    ['dash', 'Dash and console', 'Dash'], ['seats_f', 'Front seats', 'Front seats'], ['seats_r', 'Back seats', 'Back seats'],
    ['carpet', 'Carpets and mats', 'Floor'], ['door_panels', 'Door panels', 'Door panels'], ['cargo', 'Trunk space', 'Trunk space']
  ].map(([id, label, short], i) => ({ id, label, short, area: i < 21 ? 'outside' : 'inside' }));
  const LABEL = Object.fromEntries(PARTS.map(p => [p.id, p.label]));

  /* ---------- 3D model: x is forward, y is up, z is toward the passenger side ---------- */
  const W = 0.9, GW = 0.78, RW = 0.66;
  const belt = x => 0.92 + (1.0 - x) / 2.6 * 0.03;
  const faces = [];
  const add = (part, kind, pts, bias = 0) => faces.push({ part, kind, pts, bias });
  const circle = (cx, cy, z, r, n = 16) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI), z]);
  // ground shadow
  add(null, 'shadow', [[2.45, 0, -1.02], [2.45, 0, 1.02], [-2.45, 0, 1.02], [-2.45, 0, -1.02]], -9);
  // top surfaces
  add('hood', 'paint', [[2.2, 0.8, -GW], [2.2, 0.8, GW], [2.02, 0.818, W], [1.0, 0.92, W], [1.0, 0.92, -W], [2.02, 0.818, -W]]);
  add('windshield', 'glass', [[1.0, 0.92, -GW], [1.0, 0.92, GW], [0.3, 1.38, RW], [0.3, 1.38, -RW]]);
  add('roof', 'paint', [[0.3, 1.38, -RW], [0.3, 1.38, RW], [-0.9, 1.38, RW], [-0.9, 1.38, -RW]]);
  add('rear_glass', 'glass', [[-0.9, 1.38, -RW], [-0.9, 1.38, RW], [-1.6, 0.95, GW], [-1.6, 0.95, -GW]]);
  add('trunk', 'paint', [[-1.6, 0.95, -W], [-1.6, 0.95, W], [-2.05, 0.9125, W], [-2.2, 0.9, GW], [-2.2, 0.9, -GW], [-2.05, 0.9125, -W]]);
  // front and rear faces
  add('bumper_f', 'paint', [[2.2, 0.8, -GW], [2.3, 0.35, -GW], [2.3, 0.35, GW], [2.2, 0.8, GW]]);
  add('bumper_r', 'paint', [[-2.2, 0.9, GW], [-2.3, 0.35, GW], [-2.3, 0.35, -GW], [-2.2, 0.9, -GW]]);
  const onFront = (t, z) => [2.2 + 0.1 * t + 0.012, 0.8 - 0.45 * t, z], onBack = (t, z) => [-2.2 - 0.11 * t - 0.012, 0.9 - 0.55 * t, z];
  for (const s of [-1, 1]) {
    add('bumper_f', 'light', [onFront(0.1, s * 0.72), onFront(0.1, s * 0.42), onFront(0.32, s * 0.45), onFront(0.32, s * 0.72)], 0.05);
    add('bumper_r', 'tail', [onBack(0.08, s * 0.74), onBack(0.08, s * 0.44), onBack(0.26, s * 0.44), onBack(0.26, s * 0.74)], 0.05);
  }
  add('bumper_f', 'trim', [onFront(0.42, -0.36), onFront(0.42, 0.36), onFront(0.62, 0.36), onFront(0.62, -0.36)], 0.05);
  add('bumper_r', 'trim', [onBack(0.42, -0.22), onBack(0.42, 0.22), onBack(0.62, 0.22), onBack(0.62, -0.22)], 0.05);
  // sides
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'd' : 'p', z = s * W;
    add(k + '_fender', 'paint', [[2.1, 0.35, z], [2.02, 0.818, z], [1.0, 0.92, z], [1.0, 0.35, z]]);
    add(k + '_fender', 'paint', [[2.1, 0.35, z], [2.3, 0.35, s * GW], [2.2, 0.8, s * GW], [2.02, 0.818, z]]);
    add(k + '_door_f', 'paint', [[1.0, 0.35, z], [1.0, 0.92, z], [-0.15, belt(-0.15), z], [-0.15, 0.35, z]]);
    add(k + '_door_r', 'paint', [[-0.15, 0.35, z], [-0.15, belt(-0.15), z], [-1.2, belt(-1.2), z], [-1.2, 0.35, z]]);
    add(k + '_quarter', 'paint', [[-1.2, 0.35, z], [-1.2, belt(-1.2), z], [-1.6, 0.95, z], [-2.05, 0.9125, z], [-2.1, 0.35, z]]);
    add(k + '_quarter', 'paint', [[-2.1, 0.35, z], [-2.05, 0.9125, z], [-2.2, 0.9, s * GW], [-2.3, 0.35, s * GW]]);
    [[1.0, -0.15, '_door_f'], [-0.15, -1.2, '_door_r'], [-1.2, -1.6, '_quarter']].forEach(([a, b, p]) =>
      add(k + p, 'paint', [[a, belt(a), s * GW], [a, belt(a), z], [b, belt(b), z], [b, belt(b), s * GW]]));
    add(k + '_glass', 'glass', [[1.0, 0.92, s * GW], [0.3, 1.38, s * RW], [-0.9, 1.38, s * RW], [-1.6, 0.95, s * GW]]);
    add(k + '_glass', 'pillar', [[-0.12, belt(-0.12) + 0.01, s * (GW - 0.002)], [-0.12, 1.37, s * (RW + 0.008)], [-0.22, 1.37, s * (RW + 0.008)], [-0.22, belt(-0.22) + 0.01, s * (GW - 0.002)]], 0.05);
    // handles
    for (const hx of [0.15, -0.95]) add(k + (hx > 0 ? '_door_f' : '_door_r'), 'trim', [[hx, 0.78, s * (W + 0.006)], [hx - 0.22, 0.78, s * (W + 0.006)], [hx - 0.22, 0.73, s * (W + 0.006)], [hx, 0.73, s * (W + 0.006)]], 0.05);
    for (const [wx, w] of [[1.45, 'f'], [-1.45, 'r']]) {
      const part = 'wheel_' + k + w;
      add(part, 'arch', circle(wx, 0.36, s * (W + 0.004), 0.43), 0.3);
      add(part, 'tire', circle(wx, 0.36, s * (W + 0.02), 0.345), 0.5);
      add(part, 'rim', circle(wx, 0.36, s * (W + 0.03), 0.22), 0.55);
      add(part, 'hub', circle(wx, 0.36, s * (W + 0.035), 0.06, 8), 0.6);
    }
  }
  // outward normals, worked out once
  const C = [0, 0.7, 0];
  faces.forEach(f => {
    const p = f.pts, c = [0, 1, 2].map(i => p.reduce((a, q) => a + q[i], 0) / p.length);
    let n = [0, 0, 0];
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    if (f.kind !== 'shadow' && n[0] * (c[0] - C[0]) + n[1] * (c[1] - C[1]) + n[2] * (c[2] - C[2]) < 0) n = n.map(v => -v);
    if (f.kind === 'shadow') n = [0, 1, 0];
    f.n = n; f.c = c;
  });

  const COL = { paint: [232, 236, 233], glass: [64, 88, 104], light: [246, 242, 222], tail: [196, 48, 40], trim: [44, 48, 50], pillar: [30, 34, 36],
    arch: [26, 28, 30], tire: [40, 42, 44], rim: [196, 201, 204], hub: [120, 126, 130] };
  const STATE = { gold: [242, 184, 36], green: [46, 168, 92] };
  const MIX = { paint: 0.8, glass: 0.62, rim: 0.85, tire: 0.35, arch: 0.25, hub: 0.6 };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const rgb = (c, k = 1) => `rgb(${c.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;

  function draw3D(svg, states, cam) {
    const yaw = cam.yaw * Math.PI / 180, pitch = cam.pitch * Math.PI / 180;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const S = 54 * (1 - 0.14 * sp * sp), CX = 170, CY = 134 + 6 * sp, D = 11;
    const view = v => { const x = v[0] - C[0], y = v[1] - C[1], z = v[2] - C[2]; const x1 = x * cy + z * sy, z1 = -x * sy + z * cy; return [x1, y * cp - z1 * sp, y * sp + z1 * cp]; };
    const proj = v => { const [x, y, z] = view(v), f = D / (D - z); return [CX + x * S * f, CY - y * S * f, z]; };
    const L = [-0.35, 0.75, 0.56], ll = Math.hypot(...L), Ln = L.map(v => v / ll);
    const out = [];
    for (const f of faces) {
      const n = f.n, nx = n[0] * cy + n[2] * sy, nz1 = -n[0] * sy + n[2] * cy, ny = n[1] * cp - nz1 * sp, nz = n[1] * sp + nz1 * cp;
      if (f.kind !== 'shadow' && nz <= 0.02) continue;
      const pts = f.pts.map(proj), depth = view(f.c)[2] + f.bias;
      let fill, stroke = '', extra = '';
      if (f.kind === 'shadow') fill = 'rgba(0,0,0,.16)';
      else {
        const st = f.part && states[f.part];
        let base = COL[f.kind];
        if (st && MIX[f.kind] != null) base = mix(base, STATE[st], MIX[f.kind]);
        const lit = 0.62 + 0.42 * Math.max(0, nx * Ln[0] + ny * Ln[1] + nz * Ln[2]);
        fill = rgb(base, f.kind === 'glass' ? lit * 1.05 : lit);
        stroke = st && f.kind !== 'tire' && f.kind !== 'arch' ? rgb(STATE[st], 0.78) : f.kind === 'paint' ? 'rgba(60,70,64,.38)' : 'rgba(0,0,0,.25)';
        if (f.kind === 'glass' && !st) extra = ' fill-opacity=".92"';
      }
      out.push([depth, `<polygon points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${f.kind === 'paint' || f.kind === 'glass' ? 0.8 : 0.5}" stroke-linejoin="round"` : ''}${extra}${f.part ? ` data-part="${f.part}"` : ' pointer-events="none"'}/>`]);
    }
    out.sort((a, b) => a[0] - b[0]);
    svg.innerHTML = out.map(o => o[1]).join('');
  }

  /* ---------- flat layout: the car unfolded like paper, front at the top ---------- */
  const K = 58, FW = 340;
  const flat = (() => {
    const pieces = [], fx = FW / 2;
    const seq = [['bumper_f', 0.461, GW, GW], ['hood', 1.206, GW + 0.05, W], ['windshield', 0.838, GW, RW], ['roof', 1.2, RW, RW], ['rear_glass', 0.822, RW, GW], ['trunk', 0.602, W, GW + 0.05], ['bumper_r', 0.562, GW, GW]];
    let y = 14, roofMid = 0, folds = [];
    seq.forEach(([part, len, w1, w2], i) => {
      const h = len * K;
      pieces.push({ part, pts: [[fx - w1 * K, y], [fx + w1 * K, y], [fx + w2 * K, y + h], [fx - w2 * K, y + h]], label: PARTS.find(p => p.id === part).short, lx: fx, ly: y + h / 2 });
      if (part === 'roof') roofMid = y + h / 2;
      y += h;
      if (i < seq.length - 1) { folds.push([fx - Math.min(w2, seq[i + 1][2]) * K + 4, y + 2, fx + Math.min(w2, seq[i + 1][2]) * K - 4, y + 2]); y += 4; }
    });
    const height = y + 14;
    // sides: the roof edge touches the middle strip, the wheels sit furthest out
    const side = (s, k) => {
      const edge = fx + s * (RW * K + 6);
      const P = ([x, yy]) => [edge + s * (1.38 - yy) * K, roofMid - (x + 0.3) * K];
      const poly = (part, pts, glass) => pieces.push({ part, pts: pts.map(P), glass });
      poly(k + '_glass', [[1.0, 0.92], [0.3, 1.38], [-0.9, 1.38], [-1.6, 0.95]], true);
      poly(k + '_fender', [[2.28, 0.35], [2.2, 0.8], [1.0, 0.92], [1.0, 0.35]]);
      poly(k + '_door_f', [[0.98, 0.35], [0.98, 0.92], [-0.13, belt(-0.13)], [-0.13, 0.35]]);
      poly(k + '_door_r', [[-0.17, 0.35], [-0.17, belt(-0.17)], [-1.18, belt(-1.18)], [-1.18, 0.35]]);
      poly(k + '_quarter', [[-1.22, 0.35], [-1.22, belt(-1.22)], [-1.6, 0.95], [-2.2, 0.9], [-2.28, 0.35]]);
      for (const [wx, w] of [[1.45, 'f'], [-1.45, 'r']]) { const [cx, cy] = P([wx, 0.02]); pieces.push({ part: 'wheel_' + k + w, circle: [cx, cy, 0.28 * K] }); }
      const [ax, ay] = P([0.3, 1.38]), [bx, by] = P([-0.9, 1.38]);
      folds.push([ax, ay, bx, by]);
      const [tx, ty] = P([-0.3, 0.12]);
      return { tx, ty };
    };
    const d = side(-1, 'd'), p = side(1, 'p');
    return { pieces, folds, height, d, p, top: 14 };
  })();

  function drawFlat(svg, states) {
    svg.setAttribute('viewBox', `0 0 ${FW} ${flat.height.toFixed(0)}`);
    const cls = (part, glass) => `pc${glass ? ' glass' : ''}${states[part] ? ' ' + states[part] : ''}`;
    const pt = a => a.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
    let h = flat.folds.map(([a, b, c, d]) => `<line class="fold" x1="${a.toFixed(1)}" y1="${b.toFixed(1)}" x2="${c.toFixed(1)}" y2="${d.toFixed(1)}"/>`).join('');
    for (const pc of flat.pieces) {
      if (pc.circle) {
        const [x, y, r] = pc.circle;
        h += `<g data-part="${pc.part}"><circle class="${cls(pc.part)} tire" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/><circle class="hubc" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 0.42).toFixed(1)}"/></g>`;
      } else {
        const glass = pc.glass || ['windshield', 'rear_glass'].includes(pc.part);
        h += `<polygon class="${cls(pc.part, glass)}" points="${pt(pc.pts)}" data-part="${pc.part}"/>`;
        if (pc.label && (pc.pts[2][1] - pc.pts[0][1]) > 20) h += `<text class="pl" x="${pc.lx}" y="${(pc.ly + 4).toFixed(1)}">${pc.label}</text>`;
      }
    }
    h += `<text class="pl cap" x="${flat.d.tx.toFixed(0)}" y="${flat.d.ty.toFixed(0)}" transform="rotate(-90 ${flat.d.tx.toFixed(0)} ${flat.d.ty.toFixed(0)})">Driver side</text>`;
    h += `<text class="pl cap" x="${flat.p.tx.toFixed(0)}" y="${flat.p.ty.toFixed(0)}" transform="rotate(90 ${flat.p.tx.toFixed(0)} ${flat.p.ty.toFixed(0)})">Passenger side</text>`;
    h += `<text class="pl cap" x="${FW / 2}" y="9">Front</text>`;
    svg.innerHTML = h;
  }

  /* ---------- inside, seen from above with the front on the left ---------- */
  function drawCabin(svg, states) {
    const c = p => `pc${states[p] ? ' ' + states[p] : ''}`;
    svg.setAttribute('viewBox', '0 0 340 150');
    svg.innerHTML = `
      <rect class="${c('door_panels')}" data-part="door_panels" x="18" y="8" width="304" height="134" rx="30"/>
      <rect class="${c('carpet')}" data-part="carpet" x="30" y="24" width="226" height="102" rx="12"/>
      <rect class="${c('cargo')}" data-part="cargo" x="260" y="24" width="52" height="102" rx="12"/>
      <rect class="${c('dash')}" data-part="dash" x="30" y="24" width="36" height="102" rx="12"/>
      <rect class="${c('dash')}" data-part="dash" x="66" y="69" width="70" height="12" rx="5"/>
      <rect class="${c('seats_f')}" data-part="seats_f" x="84" y="32" width="52" height="34" rx="10"/>
      <rect class="${c('seats_f')}" data-part="seats_f" x="84" y="84" width="52" height="34" rx="10"/>
      <rect class="${c('seats_r')}" data-part="seats_r" x="172" y="32" width="66" height="86" rx="12"/>
      <line class="seam" x1="174" y1="61" x2="236" y2="61"/><line class="seam" x1="174" y1="89" x2="236" y2="89"/>
      <text class="pl" x="48" y="79" transform="rotate(-90 48 75)">Dash</text>
      <text class="pl" x="110" y="53">Front</text><text class="pl" x="110" y="105">seats</text>
      <text class="pl" x="205" y="79">Back seats</text>
      <text class="pl" x="154" y="79">Floor</text>
      <text class="pl" x="286" y="79" transform="rotate(-90 286 75)">Trunk</text>
      <text class="pl light" x="170" y="19">Door panels</text>`;
  }

  /* drag to turn the 3D car; a tap still reaches the part underneath */
  function attach3D(svg, get) {
    let cam = { yaw: -142, pitch: 22 }, start = null, moved = false, anim = 0, raf = 0;
    const draw = () => { raf = 0; draw3D(svg, get(), cam); };
    const later = () => { if (!raf) raf = requestAnimationFrame(draw); };
    svg.addEventListener('pointerdown', e => { cancelAnimationFrame(anim); start = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, id: e.pointerId }; moved = false; });
    svg.addEventListener('pointermove', e => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 7) return;
      if (!moved) { moved = true; try { svg.setPointerCapture(e.pointerId); } catch (er) {} }
      cam.yaw = start.yaw - dx * 0.6; cam.pitch = Math.max(4, Math.min(88, start.pitch + dy * 0.4)); later();
    });
    const end = () => { start = null; };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    svg.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    const VIEWS = { driver: [180, 14], front: [-90, 16], passenger: [0, 14], back: [90, 16], top: [90, 88], angle: [-142, 22] };
    function setView(name) {
      const v = VIEWS[name] || VIEWS.angle, from = { ...cam }, t0 = performance.now();
      let to = v[0]; while (to - from.yaw > 180) to -= 360; while (to - from.yaw < -180) to += 360;
      const step = t => { const k = Math.min(1, (t - t0) / 380), e = 1 - Math.pow(1 - k, 3); cam.yaw = from.yaw + (to - from.yaw) * e; cam.pitch = from.pitch + (v[1] - from.pitch) * e; draw(); if (k < 1) anim = requestAnimationFrame(step); };
      cancelAnimationFrame(anim); anim = requestAnimationFrame(step);
    }
    return { redraw: draw, setView, reset() { cam = { yaw: -142, pitch: 22 }; draw(); } };
  }

  window.HBCar = { PARTS, LABEL, draw3D, drawFlat, drawCabin, attach3D };
})();
