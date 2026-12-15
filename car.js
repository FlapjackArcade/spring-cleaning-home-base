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
    ['prep', 'Trash out, mats out, first vacuum', 'Prep'], ['headliner', 'Headliner', 'Headliner'],
    ['dash', 'Dash, wheel and controls', 'Dash'], ['console', 'Console and cup holders', 'Console'],
    ['seats_f', 'Front seats', 'Front seats'], ['seats_r', 'Back seats', 'Back seats'],
    ['carpet', 'Carpet', 'Carpet'], ['mats', 'Floor mats', 'Mats'], ['door_panels', 'Door panels', 'Door panels'], ['cargo', 'Trunk space', 'Trunk space'],
    ['jambs', 'Door jambs', 'Jambs'], ['glass_in', 'Inside glass', 'Inside glass'], ['final', 'Drips, dressing and last look', 'Last look']
  ].map(([id, label, short], i) => ({ id, label, short, area: i < 21 ? 'outside' : 'inside' }));

  /* ---------- the order to work in: your routine, tuned with current pro methods ---------- */
  const SECTIONS = [
    { id: 'start', side: 'inside', name: 'Get started', parts: ['prep'], tips: [
      'Take a few photos of stains or damage before you touch anything.',
      'Trash and personal items out (bag them for the client), mats out.',
      'Blow out vents and seams if you have air, then vacuum everything top to bottom.'] },
    { id: 'top', side: 'inside', name: 'Headliner', parts: ['headliner'], tips: [
      'Spray the towel or brush, never the headliner itself.',
      'Light passes only. Soaking it can loosen the glue and make it sag.'] },
    { id: 'front', side: 'inside', name: 'Dash, wheel and console', parts: ['dash', 'console'], tips: [
      'Pre-treat seats and carpet first, so they soak while you work up front.',
      'Spray onto a towel or brush around screens and buttons, then brush vents and seams.',
      'Screens get a dry or barely damp microfiber only.'] },
    { id: 'doors', side: 'inside', name: 'Door panels', parts: ['door_panels'], tips: [
      'Do these while the seats and carpet soak.',
      'Brush the pockets and switches, wipe, then a non-greasy protectant.'] },
    { id: 'seats', side: 'inside', name: 'Seats', parts: ['seats_f', 'seats_r'], tips: [
      'Cloth: agitate with a brush, then extract or blot dry.',
      'Leather: cleaner on a soft brush, wipe it off, then conditioner.',
      'Leave the steering wheel and pedals undressed so they are not slippery.'] },
    { id: 'floor', side: 'inside', name: 'Carpet and mats', parts: ['carpet', 'mats'], tips: [
      'Scrub mats outside the car and hang them to dry.',
      'Agitate the carpet, extract, then leave windows cracked or a fan on so it dries.'] },
    { id: 'trunk', side: 'inside', name: 'Trunk space', parts: ['cargo'], tips: ['Vacuum, spot treat, wipe the trim.'] },
    { id: 'jambs', side: 'inside', name: 'Door jambs', parts: ['jambs'], tips: ['On your way out: brush and wipe the jambs before the outside wash.'] },
    { id: 'wheels', side: 'outside', name: 'Wheels and tires', parts: ['wheel_df', 'wheel_pf', 'wheel_pr', 'wheel_dr'], tips: [
      'Before the paint, on cool wheels, with their own bucket and brushes.',
      'Wheel cleaner, agitate the face, barrel and tire, then rinse.'] },
    { id: 'paint_top', side: 'outside', name: 'Paint: top and front', parts: ['roof', 'hood', 'bumper_f'], tips: [
      'Rinse or foam first to lift loose dirt. No hose? Use a rinseless wash.',
      'Wash top down with two buckets, one soap and one rinse, and a clean mitt.',
      'Dry with a plush towel or a blower.',
      'Full detail: iron remover and clay where the paint feels rough, then a spray sealant.'] },
    { id: 'paint_d', side: 'outside', name: 'Paint: driver side', parts: ['d_fender', 'd_door_f', 'd_door_r', 'd_quarter'], tips: ['Same as the top: top down, lower panels last, dry, protect.'] },
    { id: 'paint_p', side: 'outside', name: 'Paint: passenger side', parts: ['p_fender', 'p_door_f', 'p_door_r', 'p_quarter'], tips: ['Same as the top: top down, lower panels last, dry, protect.'] },
    { id: 'paint_b', side: 'outside', name: 'Paint: back', parts: ['trunk', 'bumper_r'], tips: ['Lower bumper is usually the dirtiest, so it gets a fresh side of the mitt.'] },
    { id: 'glass_out', side: 'outside', name: 'Outside glass', parts: ['windshield', 'd_glass', 'p_glass', 'rear_glass'], tips: ['Two towels: one to clean, one to buff dry. Roll windows down an inch for the top edge.'] },
    { id: 'finish', side: 'both', name: 'Finish', parts: ['glass_in', 'final'], tips: [
      'Open the doors and wipe any drips from the wash.',
      'Inside glass last, so nothing gets on it after.',
      'Dress the tires, take a last look in good light and take after photos.'] }
  ];
  const ORDER = SECTIONS.flatMap(s => s.parts);
  const PKG = {
    full: { name: 'Full detail', parts: ORDER },
    refresh: { name: 'Interior refresh', parts: ['prep', 'dash', 'console', 'door_panels', 'seats_f', 'seats_r', 'carpet', 'mats', 'cargo', 'jambs', 'glass_in', 'final'] },
    maint: { name: 'Maintenance', parts: ORDER.filter(p => p !== 'headliner') }
  };
  const DIRT = {
    light: { name: 'Light', hint: 'A quick pass: vacuum or one wipe.' },
    med: { name: 'Medium', hint: 'Spray, brush, wipe.' },
    heavy: { name: 'Heavy', hint: 'Pre-treat, let it soak, agitate, then extract or go again.' }
  };
  /* ---------- steps for each part at each dirt level ----------
     Each level is [what to do, what it uses, what would make it easier]. The keys match the supply list in the app. */
  const L = (text, uses, better) => ({ text, uses: uses || [], better: better || [] });
  const paint = note => ({
    light: L('Rinseless wash: soak a plush towel, one pass per panel, flip to a clean side, then dry.' + (note ? ' ' + note : ''), ['soap', 'towels', 'dryer']),
    med: L('Rinse or pre-soak, two-bucket wash top down with a clean mitt, dry, then a spray sealant.' + (note ? ' ' + note : ''), ['soap', 'buckets', 'mitt', 'dryer', 'sealant'], ['pressure']),
    heavy: L('Pre-soak and let it dwell, two-bucket wash, iron remover then clay where it feels rough, rinse, dry, sealant.' + (note ? ' ' + note : ''), ['soap', 'buckets', 'mitt', 'dryer', 'iron', 'clay', 'sealant'], ['pressure'])
  });
  const glassOut = {
    light: L('Glass cleaner on one towel, buff dry with a second.', ['glass', 'towels']),
    med: L('Clean both directions with two towels. Roll the window down an inch for the top edge.', ['glass', 'towels']),
    heavy: L('Clean twice. Water spots or film: clay the glass, then clean and buff again.', ['glass', 'towels', 'clay'])
  };
  const wheel = {
    light: L('Rinse, wheel cleaner, quick brush of the face, rinse.', ['wheel', 'wheelbrush']),
    med: L('Wheel cleaner on the face and barrel, brush both, tire cleaner on the tire, scrub, rinse.', ['wheel', 'tire', 'wheelbrush'], ['drill']),
    heavy: L('Wheel cleaner and let it dwell, brush face, barrel and lug nuts, iron remover on brake dust, scrub the tire until the foam runs white, rinse.', ['wheel', 'tire', 'iron', 'wheelbrush'], ['drill', 'pressure'])
  };
  const seat = {
    light: L('Vacuum, then mist fabric cleaner on a towel and wipe. Leather: wipe with leather cleaner.', ['vac', 'fabric', 'towels']),
    med: L('Spray fabric cleaner, agitate with a brush, blot with a towel, vacuum when dry. Leather: cleaner on a soft brush, wipe, then conditioner.', ['vac', 'fabric', 'brushes', 'towels'], ['extractor']),
    heavy: L('Spot remover on stains, fabric cleaner, let it soak, scrub, then extract. No extractor: blot hard with damp towels and vacuum.', ['vac', 'stain', 'fabric', 'brushes', 'towels'], ['extractor', 'steamer'])
  };
  const STEPS = {
    prep: {
      light: L('Trash out, mats out, quick vacuum of the seats and floor.', ['vac']),
      med: L('Trash and mats out, brush the seams, vacuum everything top to bottom, crevice tool in the seat tracks.', ['vac', 'brushes'], ['air']),
      heavy: L('Bag trash and personal items, mats out, brush or blow out every seam, vacuum twice, pull pet hair with a rubber brush.', ['vac', 'brushes'], ['air'])
    },
    headliner: {
      light: L('Dry microfiber pass to pick up dust.', ['towels']),
      med: L('Mist fabric cleaner on a towel, wipe in one direction, blot dry.', ['fabric', 'towels']),
      heavy: L('Fabric cleaner on a soft brush, gently work the spot, blot with a clean towel. Never soak it, or it can sag.', ['fabric', 'brushes', 'towels'])
    },
    dash: {
      light: L('Dust with a dry microfiber, then a quick wipe with interior cleaner on the towel.', ['apc', 'towels']),
      med: L('Interior cleaner on the towel, brush the vents, seams and buttons, wipe, then protectant.', ['apc', 'brushes', 'towels', 'protect'], ['air']),
      heavy: L('Spray interior cleaner, agitate with a detail brush, let it sit a minute, wipe, wipe again, then protectant. Screens get a dry towel only.', ['apc', 'brushes', 'towels', 'protect'], ['steamer', 'air'])
    },
    console: {
      light: L('Wipe the console and cup holders with interior cleaner.', ['apc', 'towels']),
      med: L('Brush the cup holders and seams with interior cleaner, wipe, swab the tight spots.', ['apc', 'brushes', 'towels']),
      heavy: L('Soak the cup holders with interior cleaner, scrub with a detail brush, wipe out, repeat on sticky spots, then protectant.', ['apc', 'brushes', 'towels', 'protect'], ['steamer'])
    },
    door_panels: {
      light: L('Wipe the panels and handles with interior cleaner on the towel.', ['apc', 'towels']),
      med: L('Interior cleaner, brush the pockets, switches and handle cups, wipe, then protectant.', ['apc', 'brushes', 'towels', 'protect']),
      heavy: L('Spray and let it sit, scrub scuffs and the pockets with a brush, wipe, repeat on scuffs, protectant. Cloth inserts: fabric cleaner and blot.', ['apc', 'fabric', 'brushes', 'towels', 'protect'], ['steamer'])
    },
    seats_f: seat, seats_r: seat,
    carpet: {
      light: L('Vacuum, with the crevice tool along the edges and under the seats.', ['vac']),
      med: L('Spray fabric cleaner, scrub with a stiff brush, vacuum when it dries.', ['vac', 'fabric', 'brushes'], ['drill']),
      heavy: L('Spot remover on stains, fabric cleaner, let it soak, scrub with a stiff or drill brush, extract, then leave windows cracked so it dries.', ['vac', 'stain', 'fabric', 'brushes', 'towels'], ['extractor', 'drill'])
    },
    mats: {
      light: L('Shake out and vacuum. Rubber mats: quick wipe.', ['vac']),
      med: L('Out of the car: fabric cleaner (rubber gets interior cleaner), scrub, rinse or wipe, hang to dry.', ['vac', 'fabric', 'brushes'], ['drill']),
      heavy: L('Spot remover, fabric cleaner, scrub hard, extract or rinse, hang to dry before they go back in.', ['vac', 'stain', 'fabric', 'brushes'], ['extractor', 'drill', 'pressure'])
    },
    cargo: {
      light: L('Vacuum the trunk floor and sides.', ['vac']),
      med: L('Vacuum, spot treat with fabric cleaner, wipe the plastic trim with interior cleaner.', ['vac', 'fabric', 'apc', 'towels']),
      heavy: L('Vacuum twice, spot remover and fabric cleaner, scrub, extract, wipe the trim.', ['vac', 'stain', 'fabric', 'apc', 'brushes', 'towels'], ['extractor'])
    },
    jambs: {
      light: L('Wipe the jambs and sills with interior cleaner.', ['apc', 'towels']),
      med: L('Spray interior cleaner, brush the hinges and seals, wipe.', ['apc', 'brushes', 'towels']),
      heavy: L('Spray and let it sit, brush the hinges and seals, wipe, repeat where it is greasy.', ['apc', 'brushes', 'towels'], ['steamer'])
    },
    glass_in: {
      light: L('Glass cleaner on the towel, buff dry.', ['glass', 'towels']),
      med: L('Clean with one towel, buff with a second. Do the top edge with the window down an inch.', ['glass', 'towels']),
      heavy: L('Clean twice with fresh towels. The film from the dash takes two passes.', ['glass', 'towels'])
    },
    final: {
      light: L('Wipe any drips, quick last look.', ['towels']),
      med: L('Open the doors, wipe drips in the jambs, dress the tires, last look in good light.', ['towels', 'dressing']),
      heavy: L('Wipe drips, dress the tires, odor eliminator if it still smells, last look and after photos.', ['towels', 'dressing', 'odor'])
    },
    wheel_df: wheel, wheel_dr: wheel, wheel_pf: wheel, wheel_pr: wheel,
    windshield: glassOut, rear_glass: glassOut, d_glass: glassOut, p_glass: glassOut,
    roof: paint('Use a step stool so you reach the middle.'),
    hood: paint('Let a hot hood cool before you wash it.'),
    bumper_f: paint('Soak bugs on the bumper and grille first.'),
    trunk: paint('Wipe out the gutters around the lid.'),
    bumper_r: paint('Lower bumper is the dirtiest, so it gets a fresh mitt.'),
    d_fender: paint('Get the edge of the wheel arch.'), p_fender: paint('Get the edge of the wheel arch.'),
    d_door_f: paint(''), p_door_f: paint(''),
    d_door_r: paint(''), p_door_r: paint(''),
    d_quarter: paint('Rocker panels last, with a separate mitt.'), p_quarter: paint('Rocker panels last, with a separate mitt.')
  };
  /* which camera shows a part best */
  const VIEW_OF = {
    bumper_f: 'front', hood: 'front', windshield: 'front', roof: 'top', rear_glass: 'back', trunk: 'back', bumper_r: 'back',
    prep: 'front', headliner: 'up', dash: 'front', console: 'console', seats_f: 'seats', seats_r: 'back', carpet: 'floor', mats: 'floor',
    door_panels: 'driver', cargo: 'cargo', jambs: 'driver', glass_in: 'front', final: 'front'
  };
  const viewFor = id => VIEW_OF[id] || (/^(d_|wheel_d)/.test(id) ? 'driver' : /^(p_|wheel_p)/.test(id) ? 'passenger' : 'angle');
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
        const st0 = f.part && states[f.part], off = st0 === 'off', st = off ? '' : st0;
        let base = COL[f.kind];
        if (st && MIX[f.kind] != null) base = mix(base, STATE[st], MIX[f.kind]);
        if (off) { base = mix(base, [214, 216, 214], 0.55); extra = ' fill-opacity=".55"'; }
        const lit = 0.62 + 0.42 * Math.max(0, nx * Ln[0] + ny * Ln[1] + nz * Ln[2]);
        fill = rgb(base, f.kind === 'glass' ? lit * 1.05 : lit);
        stroke = st && f.kind !== 'tire' && f.kind !== 'arch' ? rgb(STATE[st], 0.78) : f.kind === 'paint' ? 'rgba(60,70,64,.38)' : 'rgba(0,0,0,.25)';
        if (f.kind === 'glass' && !st && !off) extra = ' fill-opacity=".92"';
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
    const cls = (part, glass) => `pc${glass ? ' glass' : ''}${states[part] ? ' ' + states[part] : ''}`; // states[part] can be 'off'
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
    const r = (p, x, y, w, h, rx) => `<rect class="${c(p)}" data-part="${p}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
    svg.setAttribute('viewBox', '0 0 340 150');
    svg.innerHTML =
      r('door_panels', 18, 8, 304, 134, 30) + r('carpet', 30, 24, 226, 102, 12) + r('cargo', 260, 24, 52, 102, 12) +
      r('dash', 30, 24, 30, 102, 10) +
      r('mats', 63, 30, 26, 34, 5) + r('mats', 63, 86, 26, 34, 5) + r('mats', 143, 30, 26, 34, 5) + r('mats', 143, 86, 26, 34, 5) +
      r('console', 60, 68, 82, 14, 5) +
      r('seats_f', 92, 30, 48, 36, 10) + r('seats_f', 92, 84, 48, 36, 10) + r('seats_r', 172, 30, 66, 90, 12) +
      r('jambs', 84, 9, 9, 14, 2) + r('jambs', 84, 127, 9, 14, 2) + r('jambs', 163, 9, 9, 14, 2) + r('jambs', 163, 127, 9, 14, 2) +
      `<line class="seam" x1="174" y1="60" x2="236" y2="60"/><line class="seam" x1="174" y1="90" x2="236" y2="90"/>
      <text class="pl" x="45" y="79" transform="rotate(-90 45 75)">Dash</text>
      <text class="pl" x="116" y="51">Front</text><text class="pl" x="116" y="105">seats</text>
      <text class="pl" x="205" y="79">Back seats</text>
      <text class="pl" x="286" y="79" transform="rotate(-90 286 75)">Trunk</text>
      <text class="pl light" x="170" y="19">Door panels</text>`;
  }

  /* ---------- inside: a 3D cabin you look around in, from between the front seats ---------- */
  const IN = [], CAB = [-0.2, 0.95, 0];
  const inAdd = (part, kind, pts, toward, bias = 0) => IN.push({ part, kind, pts, toward, bias });
  const lerp = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
  function tiles(part, kind, a, b, c, d, n, m, bias) {
    const P = (u, v) => lerp(lerp(a, b, u), lerp(d, c, u), v);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++)
      inAdd(part, kind, [P(i / n, j / m), P((i + 1) / n, j / m), P((i + 1) / n, (j + 1) / m), P(i / n, (j + 1) / m)], 'in', bias);
  }
  /* a shape drawn side-on (x forward, y up) and stretched across the car from z0 to z1 */
  function prism(part, kind, prof, z0, z1) {
    const c = [prof.reduce((s, p) => s + p[0], 0) / prof.length, prof.reduce((s, p) => s + p[1], 0) / prof.length, (z0 + z1) / 2];
    inAdd(part, kind, prof.map(([x, y]) => [x, y, z0]), c);
    inAdd(part, kind, prof.map(([x, y]) => [x, y, z1]), c);
    prof.forEach((p, i) => { const q = prof[(i + 1) % prof.length]; inAdd(part, kind, [[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], c); });
  }
  const disc = (c, ax, ay, r, n = 18) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI; return c.map((v, k) => v + r * (Math.cos(t) * ax[k] + Math.sin(t) * ay[k])); });
  // floor, footwell wall, headliner
  tiles('carpet', 'carpet', [1.05, 0.4, -0.8], [-1.3, 0.4, -0.8], [-1.3, 0.4, 0.8], [1.05, 0.4, 0.8], 5, 4);
  tiles('carpet', 'carpet', [1.05, 0.4, -0.8], [1.05, 0.64, -0.8], [1.05, 0.64, 0.8], [1.05, 0.4, 0.8], 1, 4);
  tiles('headliner', 'fabric', [0.36, 1.34, -0.68], [-1.0, 1.34, -0.68], [-1.0, 1.34, 0.68], [0.36, 1.34, 0.68], 4, 3);
  for (const [x0, x1] of [[0.95, 0.32], [-0.48, -0.92]]) for (const [z0, z1] of [[-0.72, -0.2], [0.2, 0.72]])
    inAdd('mats', 'mat', [[x0, 0.412, z0], [x1, 0.412, z0], [x1, 0.412, z1], [x0, 0.412, z1]], 'in', 0.05);
  // sides: door panels below the window line, glass above, jambs at the door openings
  const beltIn = x => 0.92 + (1.0 - x) / 2.6 * 0.03;
  for (const s of [-1, 1]) {
    const z = s * 0.8;
    tiles('door_panels', 'panel', [1.0, 0.4, z], [-1.3, 0.4, z], [-1.3, beltIn(-1.3), z], [1.0, beltIn(1.0), z], 4, 1);
    for (const [a1, b1] of [[0.9, 0.0], [-0.3, -1.1]]) {
      inAdd('door_panels', 'trim', [[a1, 0.7, s * 0.775], [b1, 0.7, s * 0.775], [b1, 0.75, s * 0.775], [a1, 0.75, s * 0.775]], 'in', 0.05);
      inAdd('door_panels', 'trim', [[a1 - 0.15, 0.82, s * 0.774], [a1 - 0.3, 0.82, s * 0.774], [a1 - 0.3, 0.86, s * 0.774], [a1 - 0.15, 0.86, s * 0.774]], 'in', 0.06);
    }
    for (const [j0, j1] of [[1.0, 0.93], [-0.1, -0.2], [-1.18, -1.26]])
      inAdd('jambs', 'jamb', [[j0, 0.42, s * 0.79], [j1, 0.42, s * 0.79], [j1, beltIn(j1), s * 0.79], [j0, beltIn(j0), s * 0.79]], 'in', 0.04);
    inAdd('glass_in', 'glassin', [[1.0, 0.92, s * 0.78], [0.33, 1.34, s * 0.68], [-0.98, 1.34, s * 0.68], [-1.55, 0.95, s * 0.78]], 'in');
    inAdd(null, 'pillar', [[-0.1, beltIn(-0.1), s * 0.775], [-0.1, 1.34, s * 0.675], [-0.24, 1.34, s * 0.675], [-0.24, beltIn(-0.24), s * 0.775]], 'in', 0.05);
  }
  inAdd('glass_in', 'glassin', [[1.0, 0.92, -0.78], [0.33, 1.34, -0.68], [0.33, 1.34, 0.68], [1.0, 0.92, 0.78]], 'in');
  inAdd('glass_in', 'glassin', [[-0.98, 1.34, -0.68], [-1.55, 0.95, -0.78], [-1.55, 0.95, 0.78], [-0.98, 1.34, 0.68]], 'in');
  // dash with screen and steering wheel
  prism('dash', 'dash', [[1.05, 0.62], [1.05, 0.97], [0.86, 1.0], [0.64, 0.9], [0.64, 0.68], [0.8, 0.62]], -0.8, 0.8);
  inAdd('dash', 'screen', [[0.638, 0.76, -0.16], [0.638, 0.76, 0.16], [0.638, 0.88, 0.16], [0.638, 0.88, -0.16]], 'in', 0.05);
  const wax = [0, 0, 1], way = [-0.3, 0.954, 0], wc = [0.5, 0.86, -0.42];
  inAdd('dash', 'wheel', disc(wc, wax, way, 0.18), 'in', 0.08);
  inAdd('dash', 'dash', disc([wc[0] - 0.006, wc[1] - 0.002, wc[2]], wax, way, 0.14), 'in', 0.1);
  inAdd('dash', 'wheel', disc([wc[0] - 0.012, wc[1] - 0.004, wc[2]], wax, way, 0.06, 10), 'in', 0.12);
  // console between the front seats
  prism('console', 'console', [[0.64, 0.4], [0.64, 0.66], [-0.5, 0.66], [-0.5, 0.4]], -0.13, 0.13);
  for (const cx of [0.28, 0.12]) inAdd('console', 'cup', disc([cx, 0.662, 0], [1, 0, 0], [0, 0, 1], 0.045, 10), 'in', 0.05);
  inAdd('console', 'cup', [[0.5, 0.663, -0.06], [0.4, 0.663, -0.06], [0.4, 0.663, 0.06], [0.5, 0.663, 0.06]], 'in', 0.05);
  // front seats
  for (const s of [-1, 1]) {
    const z0 = s < 0 ? -0.66 : 0.2, z1 = s < 0 ? -0.2 : 0.66;
    prism('seats_f', 'seat', [[0.3, 0.46], [0.3, 0.6], [-0.26, 0.62], [-0.26, 0.46]], z0, z1);
    prism('seats_f', 'seat', [[-0.2, 0.6], [-0.36, 0.6], [-0.5, 1.08], [-0.36, 1.08]], z0, z1);
    prism('seats_f', 'seat', [[-0.4, 1.1], [-0.5, 1.1], [-0.54, 1.27], [-0.44, 1.27]], z0 + 0.1, z1 - 0.1);
  }
  // back seat
  prism('seats_r', 'seat', [[-0.6, 0.42], [-0.6, 0.62], [-1.12, 0.64], [-1.12, 0.42]], -0.76, 0.76);
  prism('seats_r', 'seat', [[-1.06, 0.62], [-1.22, 0.62], [-1.36, 1.0], [-1.2, 1.0]], -0.76, 0.76);
  for (const zc of [-0.5, 0, 0.5]) prism('seats_r', 'seat', [[-1.24, 1.01], [-1.34, 1.01], [-1.37, 1.13], [-1.27, 1.13]], zc - 0.13, zc + 0.13);
  // trunk space behind the back seat
  tiles('cargo', 'carpet', [-1.36, 0.62, -0.76], [-2.0, 0.62, -0.76], [-2.0, 0.62, 0.76], [-1.36, 0.62, 0.76], 2, 2);
  tiles('cargo', 'panel', [-2.0, 0.62, -0.76], [-2.0, 0.62, 0.76], [-2.0, 0.95, 0.76], [-2.0, 0.95, -0.76], 1, 2);
  // normals: shell pieces face the middle of the cabin, solid pieces face out
  IN.forEach(f => {
    const p = f.pts, c = [0, 1, 2].map(i => p.reduce((a, q) => a + q[i], 0) / p.length);
    let n = [0, 0, 0];
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    const ref = f.toward === 'in' ? CAB.map((v, i) => v - c[i]) : c.map((v, i) => v - f.toward[i]);
    if (n[0] * ref[0] + n[1] * ref[1] + n[2] * ref[2] < 0) n = n.map(v => -v);
    f.n = n; f.c = c;
  });
  const ICOL = { carpet: [72, 76, 80], mat: [40, 42, 44], fabric: [212, 208, 200], panel: [96, 100, 104], trim: [58, 60, 62], jamb: [176, 180, 182],
    glassin: [132, 168, 190], pillar: [86, 90, 94], dash: [56, 60, 64], screen: [22, 28, 34], wheel: [34, 36, 38], console: [66, 70, 74], cup: [24, 26, 28], seat: [110, 106, 100] };
  const IMIX = { carpet: 0.72, mat: 0.72, fabric: 0.62, panel: 0.72, trim: 0.5, jamb: 0.8, glassin: 0.55, dash: 0.72, screen: 0.3, wheel: 0.55, console: 0.72, cup: 0.3, seat: 0.72 };

  function drawInside(svg, states, cam) {
    const yaw = cam.yaw * Math.PI / 180, pitch = cam.pitch * Math.PI / 180;
    const f = [Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)], r = [-Math.sin(yaw), 0, Math.cos(yaw)];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    /* the camera stands a little back from where it looks, like stepping back to see a whole side */
    const EYE = [-0.32 - 0.3 * Math.cos(yaw), 1.18 - 0.08 * Math.sin(pitch), -0.3 * Math.sin(yaw)];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], F = 150, CX = 170, CY = 130, NEAR = 0.05;
    const toCam = p => { const d = [p[0] - EYE[0], p[1] - EYE[1], p[2] - EYE[2]]; return [dot(d, r), dot(d, u), dot(d, f)]; };
    const L = [0.25, 0.92, 0.3], out = [];
    for (const fc of IN) {
      const back = [EYE[0] - fc.c[0], EYE[1] - fc.c[1], EYE[2] - fc.c[2]];
      if (dot(fc.n, back) <= 0) continue;
      const poly = fc.pts.map(toCam), cl = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], ai = a[2] > NEAR, bi = b[2] > NEAR;
        if (ai) cl.push(a);
        if (ai !== bi) { const t = (NEAR - a[2]) / (b[2] - a[2]); cl.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); }
      }
      if (cl.length < 3) continue;
      const pts = cl.map(([x, y, z]) => [CX + x / z * F, CY - y / z * F]);
      if (pts.every(p => p[0] < -20) || pts.every(p => p[0] > 360) || pts.every(p => p[1] < -20) || pts.every(p => p[1] > 280)) continue;
      const dist = Math.hypot(...back) - fc.bias;
      const st0 = fc.part && states[fc.part], off = st0 === 'off', st = off ? '' : st0;
      let base = ICOL[fc.kind];
      if (st) base = mix(base, STATE[st], IMIX[fc.kind] || 0.6);
      if (off) base = mix(base, [200, 202, 200], 0.45);
      const lit = (0.7 + 0.34 * Math.max(0, dot(fc.n, L))) * (1 - Math.min(0.2, dist * 0.07));
      const op = fc.kind === 'glassin' ? (st ? 0.75 : 0.42) : off ? 0.6 : 1;
      const stroke = st ? rgb(STATE[st], 0.75) : 'rgba(0,0,0,.22)';
      out.push([dist, `<polygon points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="${rgb(base, lit)}"${op < 1 ? ` fill-opacity="${op}"` : ''} stroke="${stroke}" stroke-width="${st ? 1.1 : 0.5}" stroke-linejoin="round"${fc.part ? ` data-part="${fc.part}"` : ' pointer-events="none"'}/>`]);
    }
    out.sort((a, b) => b[0] - a[0]);
    svg.innerHTML = `<rect x="-10" y="-10" width="360" height="280" fill="rgb(206,220,228)" pointer-events="none"/>` + out.map(o => o[1]).join('');
  }

  /* drag to turn the car or look around inside; a tap still reaches the part underneath */
  function attachView(svg, get, o) {
    let cam = { yaw: o.init[0], pitch: o.init[1] }, start = null, moved = false, anim = 0, raf = 0;
    const draw = () => { raf = 0; o.draw(svg, get(), cam); };
    const later = () => { if (!raf) raf = requestAnimationFrame(draw); };
    svg.addEventListener('pointerdown', e => { cancelAnimationFrame(anim); start = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, id: e.pointerId }; moved = false; });
    svg.addEventListener('pointermove', e => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 7) return;
      if (!moved) { moved = true; try { svg.setPointerCapture(e.pointerId); } catch (er) {} }
      cam.yaw = start.yaw + dx * o.kx; cam.pitch = Math.max(o.pmin, Math.min(o.pmax, start.pitch + dy * o.ky)); later();
    });
    const end = () => { start = null; };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    svg.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    function setView(name) {
      const v = o.views[name] || o.views[o.home], from = { ...cam }, t0 = performance.now();
      let to = v[0]; while (to - from.yaw > 180) to -= 360; while (to - from.yaw < -180) to += 360;
      const step = t => { const k = Math.min(1, (t - t0) / 420), e = 1 - Math.pow(1 - k, 3); cam.yaw = from.yaw + (to - from.yaw) * e; cam.pitch = from.pitch + (v[1] - from.pitch) * e; draw(); if (k < 1) anim = requestAnimationFrame(step); };
      cancelAnimationFrame(anim); anim = requestAnimationFrame(step);
    }
    return { redraw: draw, setView, has: name => !!o.views[name], reset() { cancelAnimationFrame(anim); cam = { yaw: o.init[0], pitch: o.init[1] }; draw(); } };
  }
  const attach3D = (svg, get) => attachView(svg, get, { draw: draw3D, init: [-142, 22], kx: -0.6, ky: 0.4, pmin: 4, pmax: 88, home: 'angle',
    views: { driver: [180, 14], front: [-90, 16], passenger: [0, 14], back: [90, 16], top: [90, 88], angle: [-142, 22] } });
  const attachInside = (svg, get) => attachView(svg, get, { draw: drawInside, init: [0, -14], kx: -0.32, ky: 0.28, pmin: -72, pmax: 70, home: 'front',
    views: { front: [0, -14], driver: [-90, -10], passenger: [90, -10], back: [180, -14], floor: [0, -62], up: [-10, 64], console: [0, -48], seats: [-40, -42], cargo: [180, -4] } });

  window.HBCar = { PARTS, LABEL, SECTIONS, ORDER, PKG, DIRT, STEPS, viewFor, draw3D, drawInside, drawFlat, drawCabin, attach3D, attachInside };
})();
