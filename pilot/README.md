# Core 0.6 pilot · Home Base side (local development copy)

**Not part of the app, and not for merging as is.** No app file changes, so the
published Home Base (1.18.0) stays exactly as it is. This repo is public and its
root is published as the site, so these files would be published too if this
branch were merged. Keep it as a review branch.

The pilot runs a separate development copy on `http://127.0.0.1:49001`, for one
Linux computer. That address has its own storage, so it starts empty. Use
fictional data only: `node pilot/make-fixture.mjs NEW_FILE.json`, then More →
Restore a backup in the pilot copy.

## What it does

A small **Core pilot** card sits in the corner. It is off until you turn it on.

- **Turn on:** paste a one-time `homebase` invitation from the Core terminal.
  The token stays in this page's memory only, so a reload forgets it.
- **First copy:** before anything goes, the card shows what would be sent
  (upcoming bookings with their day, start time or "no start time" and service,
  how many have no time, service averages), built from the saved state. Nothing
  is sent until you tap **Publish this copy**.
- **What you checked is what goes.** Publish first waits for any save still
  being written, then rebuilds the copy from the latest saved schedule (another
  window's saves included) and compares it with the one you checked. If any
  booking was added, removed or moved, gained or lost a start time, or a service
  average changed, nothing is sent: the card says what changed and asks you to
  **Check again**. A time move that keeps every count the same still counts. An
  edit saved here while the check is open marks it out of date straight away, and
  changing it back doesn't undo that.
- **An approval lasts until the copy leaves.** The saved schedule is read again
  after Core gives its revision, right before the copy goes. If a save landed or is
  still being written at any point until then, nothing is sent.
- **Skipped bookings block the check.** If any booking can't be sent as is,
  **Publish this copy** is off. Fixing the booking isn't an approval: check again.
- **Automatic publishing starts only after Core accepts a checked copy.** If Core
  can't be reached for that first copy, nothing is queued. Tap Publish again when
  it's back, or check again if something changed.
- **After each later save,** the copy that was actually written to storage goes
  through `schedule.js` (the same writer as More → Schedule only, for Morning
  Prep) and `publisher.saved()`. Only service averages and each upcoming booking's
  date, time, catalogue service name and matching code leave Home Base. Never
  clients, phones, addresses, cars, prices, notes, photos or raw booking IDs.
- **Disconnected** (once publishing is on): saving here never waits for Core. The card shows "Offline
  since …" and that the newest copy is waiting. It retries when the browser comes
  back online, when the page becomes visible, every 20 seconds while waiting, and
  on **Retry now**. Only the newest projection goes; older waiting ones are
  dropped.
- **Incomplete projection** (for example a booking with no ID, or two services
  with the same name): nothing is sent, and the card says why. Morning Prep keeps
  the last copy Core received.
- **Competing revision:** Home Base stops sending, shows the check again and
  waits for you to tap **Publish this copy**. It never retries by replacing the
  revision on its own, and the same comparison runs first: an edit after that
  check needs a fresh check.
- **Revoked:** the card says "Pair again". Saving here carries on.
- **Closed tab:** pair again (revoke the old Home Base pairing first, Core only
  allows one). The first copy is rebuilt from the last saved state, including any
  edits that never reached Core.

## How it's built

- `serve.mjs` serves the app files with the four hooks in `hook.mjs` applied in
  memory: `persist()` marks a save as pending from the moment it is scheduled
  until it is written, then hands the copy that was actually saved to the pilot;
  a read-only bridge exposes the saved state, whether a save is pending, today and
  VERSION; and the service worker registration is switched off. Each hook needs
  its anchor exactly once, or the server refuses to start. No `sw.js` is served
  and nothing registers one. A Content Security Policy allows connections only
  to itself and the relay, and the one inline script by hash. It answers only to
  its exact loopback Host.
- `core-sync.mjs` is Core's `browser/sync.mjs`, read from your local Core checkout
  and refused unless it matches the pinned SHA-256 (Core 8d64b8a). Core is private,
  so its code is never copied into this public repo.

## Run it (Linux, Node 24)

```sh
# Terminal 1, in the Core checkout, with a fresh private state directory
export XDG_STATE_HOME=$(mktemp -d)
npm start
# Terminal 2, in this repo
node pilot/serve.mjs --core ../flapjack-core
# Terminal 3, in the Core checkout, same XDG_STATE_HOME as terminal 1
node src/cli.mjs invite homebase http://127.0.0.1:49001
```

## Tests

```sh
cd pilot && npm install
CORE_DIR=../../flapjack-core npm test
```

Runs the real app files in jsdom against Core's real relay on an ephemeral
loopback port, with fictional records, and Core's pinned Morning Prep reader:
off by default; check before the first copy; normal save, time change, TBD and
cancellation through Home Base's own booking form; offline edits; a lost
acknowledgement (duplicate delivery); a competing revision; skipped projections;
revocation; a closed tab; an edit after the check (a second missing time, and a
same-count time move); a save from another window caught at publish time; a
Publish tapped while a save is still being written; the same comparison after a
competing revision; a skipped booking that is repaired, before the first copy and
after a competing revision; a save, a pending save, another window's save, Check
again and Disconnect while the last read or Core's revision is still on its way,
for both; a first copy Core never confirmed; a save made while the checked copy is
on the wire; no service worker registration (with the published app as
the control); and that no client detail, note, price, raw ID or token appears in
any request or in storage. The published files' hashes are checked before and
after.

## Roll back

Stop the server and delete `pilot/`. Nothing else changed.
