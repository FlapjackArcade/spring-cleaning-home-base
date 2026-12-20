#!/usr/bin/env node
// Local development copy of Home Base with the Core 0.6 pilot, for one Linux computer.
//   node pilot/serve.mjs --core ../flapjack-core
// Serves the app on http://127.0.0.1:49001 only, with the pilot hooks applied in
// memory. The published app files are never written. No service worker, so
// nothing is cached. This origin has its own storage: use fictional data only.
// Core's browser/sync.mjs comes from a local Core checkout and must match the
// pinned SHA-256 below. Core's code is never copied into this public repo.
import {createServer} from 'node:http';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchApp, patchIndex} from './hook.mjs';

export const PORT = 49001;
export const RELAY = 'http://127.0.0.1:47831';
// FlapjackArcade/flapjack-core 8d64b8a, browser/sync.mjs. Re-pin after reviewing a newer adapter.
export const SYNC_SHA256 = 'b0c399f0c86b4fe6b8ede3bc3ad07d15eee6d4e8c88fc63a663711f8fe7b9de2';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '..');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json'};
const typeOf = name => TYPES[name.slice(name.lastIndexOf('.'))];
const APP_FILES = /^(?:index\.html|[\w-]+\.(?:js|css)|manifest\.webmanifest|version\.json)$/;

export function coreAdapter(coreDir) {
  const text = readFileSync(join(resolve(coreDir), 'browser', 'sync.mjs'));
  const sum = createHash('sha256').update(text).digest('hex');
  if (sum !== SYNC_SHA256) throw Error('Core browser/sync.mjs does not match the reviewed copy. Review it, then update SYNC_SHA256.');
  return text;
}

export function files(coreDir) {
  const out = new Map();
  for (const name of readdirSync(root)) {
    if (name === 'sw.js' || !APP_FILES.test(name) || !statSync(join(root, name)).isFile()) continue;
    out.set('/' + name, readFileSync(join(root, name)));
  }
  for (const name of readdirSync(join(root, 'icons'))) {
    if (/^[\w.-]+\.(?:png|svg)$/.test(name)) out.set('/icons/' + name, readFileSync(join(root, 'icons', name)));
  }
  out.set('/app.js', Buffer.from(patchApp(out.get('/app.js').toString('utf8'))));
  out.set('/index.html', Buffer.from(patchIndex(out.get('/index.html').toString('utf8'))));
  out.set('/', out.get('/index.html'));
  out.set('/core-sync.mjs', coreAdapter(coreDir));
  for (const name of ['core-pilot.mjs', 'pilot.mjs']) out.set('/' + name, readFileSync(join(here, name)));
  return out;
}

// index.html has one small inline script (the saved look). Allow exactly that script by its hash.
export function policy(html) {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  return ["default-src 'self'", `script-src 'self' ${hashes.join(' ')}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", `connect-src 'self' ${RELAY}`, "manifest-src 'self'", "worker-src 'none'",
    "object-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
}

export async function serve({core, port = PORT} = {}) {
  const table = files(core), csp = policy(table.get('/index.html').toString());
  let host;
  const server = createServer((req, res) => {
    const path = req.url.split(/[?#]/)[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', csp);
    const body = table.get(path);
    if (req.headers.host !== host) { res.writeHead(403); return res.end(); }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (!body) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {'Content-Type': typeOf(path === '/' ? '.html' : path) || 'application/octet-stream'});
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  host = '127.0.0.1:' + server.address().port;
  return {origin: 'http://' + host, close: () => new Promise(r => { server.close(r); server.closeAllConnections(); })};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--core');
  const core = i > 0 ? process.argv[i + 1] : process.env.CORE_DIR;
  if (!core) {
    console.log('Usage: node pilot/serve.mjs --core PATH_TO_LOCAL_FLAPJACK_CORE_CHECKOUT');
    process.exitCode = 1;
  } else {
    try {
      const {origin, close} = await serve({core});
      console.log('Home Base pilot copy · ' + origin + '/ · fictional data only');
      console.log('Pair: node src/cli.mjs invite homebase ' + origin + '   (in the Core checkout)');
      console.log('Ctrl+C to stop.');
      for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => close());
    } catch (e) {
      console.error(e.code === 'EADDRINUSE' ? 'Port ' + PORT + ' is busy.' : e.message);
      process.exitCode = 1;
    }
  }
}
