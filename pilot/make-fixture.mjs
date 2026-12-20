#!/usr/bin/env node
// Writes a FICTIONAL Home Base backup for the pilot copy, dated around today.
//   node pilot/make-fixture.mjs NEW_FILE.json
// Restore it in the pilot copy (http://127.0.0.1:49001) with More, Restore a backup.
// Never use a real backup in the pilot copy. Refuses to overwrite a file.
import {writeFileSync} from 'node:fs';

export function fictional(today = new Date()) {
  const day = n => { const d = new Date(today); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const services = [['svc_full', 'Full Detail'], ['svc_int', 'Interior Refresh'], ['svc_ext', 'Exterior Wash & Seal']]
    .map(([id, name]) => ({id, name, prices: {sedan: 150, two: null, three: null}}));
  const job = (id, n, serviceId, minutes) => ({id, date: day(n), serviceId, minutes, client: 'Sam Sample', vehicle: 'Blue test car', amount: 150, tip: 0, method: 'Cash', notes: 'Fictional'});
  const booking = (id, n, time, serviceId) => ({id, date: day(n), time, serviceId, status: 'booked', client: 'Sam Sample', phone: '555-0199',
    address: '1 Sample Lane', vehicle: 'Blue test car', size: 'sedan', price: 150, notes: 'Fictional gate code 0000', createdAt: new Date(today).toISOString()});
  return {
    app: 'spring-cleaning-home-base', exportedAt: new Date(today).toISOString(), v: 6,
    jobs: [job('fx_job_1', -6, 'svc_full', 200), job('fx_job_2', -4, 'svc_full', 220), job('fx_job_3', -2, 'svc_int', 95)],
    clients: [{id: 'fx_client_1', name: 'Sam Sample', phone: '555-0199', vehicles: [{id: 'fx_car_1', desc: 'Blue test car', size: 'sedan'}]}],
    bookings: [booking('fx_bk_1', 2, '09:00', 'svc_full'), booking('fx_bk_2', 3, '', 'svc_int'), booking('fx_bk_3', 5, '13:30', 'svc_ext')],
    savings: [], docs: [], expenses: [], checks: [], supplies: [], drives: [], taxSet: [],
    settings: {goal: 500, weekStart: 1, remindDays: 3, services, addons: []}, photos: []
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [file] = process.argv.slice(2);
  if (!file) { console.log('Usage: node pilot/make-fixture.mjs NEW_FILE.json'); process.exitCode = 1; }
  else {
    try { writeFileSync(file, JSON.stringify(fictional(), null, 1), {flag: 'wx', mode: 0o600}); console.log('Fictional Home Base backup written. Restore it only in the pilot copy.'); }
    catch (e) { console.error(e.code === 'EEXIST' ? 'That file already exists. Choose a new name.' : 'Could not write the file.'); process.exitCode = 1; }
  }
}
