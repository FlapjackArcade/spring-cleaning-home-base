// Core 0.6 pilot hooks for the LOCAL DEVELOPMENT COPY only.
// pilot/serve.mjs applies these to an in-memory copy of app.js and index.html.
// The published app files are never changed. Each anchor must appear exactly
// once; if Home Base changes around one, the server refuses to start.

const BRIDGE = `/* Core pilot bridge · added in memory by pilot/serve.mjs for the local development copy only. */
window.HomeBasePilotHost = Object.freeze({
  // The state as it was last persisted, read back from storage (after a reload too).
  load: async () => { const s = await load(); return s && s.settings ? JSON.parse(JSON.stringify(s)) : null; },
  today: () => today(),
  version: VERSION
});
`;

export const APP_ANCHORS = [
  // After a successful local save, hand the copy that was actually persisted to the pilot.
  ["    try { localStorage.setItem(LSKEY, JSON.stringify(copy)); ok = true; } catch (e) {}\n",
   "    try { localStorage.setItem(LSKEY, JSON.stringify(copy)); ok = true; } catch (e) {}\n" +
   "    if (ok && window.HomeBasePilot) window.HomeBasePilot.saved(copy);\n"],
  ['/* ---------- helpers ---------- */', BRIDGE + '/* ---------- helpers ---------- */']
];

function once(text, find, label) {
  const first = text.indexOf(find);
  if (first < 0 || text.indexOf(find, first + 1) >= 0) {
    throw Error(`Home Base changed near ${label}. Update pilot/hook.mjs before running the pilot.`);
  }
  return first;
}

export function patchApp(src) {
  let out = src;
  APP_ANCHORS.forEach(([find, replace], i) => {
    const at = once(out, find, 'app.js anchor ' + (i + 1));
    out = out.slice(0, at) + replace + out.slice(at + find.length);
  });
  return out;
}

export const ENTRY = '<script type="module" src="core-pilot.mjs"></script>';
export function patchIndex(html) {
  const tag = '<script src="app.js"></script>\n';
  const at = once(html, tag, 'index.html app.js script');
  return html.slice(0, at + tag.length) + ENTRY + '\n' + html.slice(at + tag.length);
}
