// Browser entry for the local development copy. Loaded only by pilot/serve.mjs.
// core-sync.mjs is Core's reviewed browser/sync.mjs, served from a local Core
// checkout after a pinned SHA-256 check. It is never fetched from GitHub.
import * as sync from './core-sync.mjs';
import {createPilot} from './pilot.mjs';

if (window.HomeBasePilotHost && window.HBSchedule) {
  const pilot = createPilot({win: window, host: window.HomeBasePilotHost, sync});
  window.HomeBasePilot = Object.freeze({saved: pilot.saved});
  pilot.start();
}
