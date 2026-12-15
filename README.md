# Spring Cleaning Home Base

One phone app for the detailing business. It works with no signal and keeps everything on the phone. Version 1.1.0 has the jobs and earnings tracker and the client list.

## What's in it
- **Home:** this week and this month earned, savings progress toward the monthly goal, recent jobs, a reminder to save a backup.
- **Clients:** everyone you've done a job for, built from the names on your jobs. Each client has phone, email, area, cars, notes and a maintenance plan (every 2 weeks or monthly). Call, Text and Email buttons, total spent, job history, and a Due badge when a plan visit is coming up. Due clients also show on Home.
- **Invoices and quotes:** make a quote or invoice from the price list (prices follow the car size), with your own lines, quantities and a discount. Quotes go Draft, Sent, then Client said yes or no, and a yes becomes an invoice in one tap. Invoices go Draft, Sent, Paid, with an Overdue badge past the due date. Mark as paid can add the job to your earnings, and any logged job can make a paid receipt. Preview shows a branded page; Share as text opens the phone's share menu and Print or save PDF makes a PDF. Nothing is sent to anyone unless you send it yourself. Unpaid invoices show on Home.
- **Jobs:** every job, grouped by month, with search. Tap a job to edit or delete it (delete has Undo).
- **Log a job (+ button):** date, client, vehicle, size, service, add-ons, amount paid (filled in from the price list, can be changed), tip, how they paid, money put toward savings (20% and 30% buttons), notes.
- **Money:** last 8 weeks or 6 months as bars, this week or month by service and by payment method, savings by month, and "Add money set aside" for savings that didn't come from a job.
- **More:** your business details for invoices and quotes, savings goal (starts at $500), week start day, the price list (from the website, editable), backup and restore, and install help.

## Putting it online so the phone can install it
The app needs to be loaded once from a web address (https). After that it runs offline from the home screen.

Recommended: **Netlify Drop** (free plan).
1. On the computer, open app.netlify.com/drop.
2. Drag the `app` folder (or the file `Home-Base-1.1.0-upload.zip`) onto the page.
3. Sign up for a free account when it offers, and claim the site so it stays online.
4. If Netlify marks the site private, switch it to public in the site settings. Your job data is never on the site, only the app itself.
5. Open the site address on the phone.

## Updating to a new version
1. On the computer, unzip the new upload file (for example `Home-Base-1.1.0-upload.zip`).
2. In Netlify, open the Home Base project, go to Deploys, and drag the unzipped folder onto the drop area under Production deploys.
3. On the phone, close Home Base fully and open it again. Within a minute it shows "A new version of Home Base is ready." Tap Reload.

Your jobs, clients and savings are kept through updates. They live in the phone's storage for the app, not on the site.

**Private vs public site:** a private Netlify site only opens for someone signed in to Netlify. The home screen app may not stay signed in, and then it can't download updates (it keeps running the version it has, safely). Setting the site to Public fixes that: Project configuration > General > Visitor access > Project visibility > Public. Only the app's code is public. Your data is never on the site.

**Hands-off updates:** if the Netlify project is linked to a GitHub repository, every new version pushed there goes live by itself, with no dragging.

Other option: GitHub Pages (free) if you already use GitHub: make a repository, upload these files, then Settings > Pages > Deploy from branch.

## Installing on the phone
- **iPhone (Safari):** open the site address, tap Share, then Add to Home Screen, then Add. Open Home Base from the icon.
- **Android (Chrome):** open the site address, tap the ⋮ menu, then Install app or Add to Home screen.

Log jobs only in the installed app. On iPhone the home screen app keeps its own data, separate from the Safari tab.

## Keeping data safe
- Data lives in the phone's storage for this app (IndexedDB, with a copy in localStorage). The app asks the phone to keep it.
- **More > Save a backup file** once a week and keep the file in Files or iCloud Drive. Deleting the app from the home screen deletes its data.
- **Restore from a backup file** adds jobs from the file without doubling anything up (matching by each job's id).
- **Spreadsheet (CSV)** exports all jobs for Numbers, Excel or Google Sheets.

## Adding more tools later
Each new tool is a new tab in this same app (Clients and invoices and quotes are in; booking site sync is next). Every record has an `id`, `createdAt` and `updatedAt`, so data can be merged and synced later.

## What syncing with the booking site would take
The booking site and its owner desk are on ChatGPT's site builder, behind Sign in with ChatGPT. There is no known way for another app to read its bookings. Options:
1. **Move the bookings to a place you own:** export the site code and appointments (OpenAI's help page says to ask Codex for the export), host the site yourself, and keep bookings in a small online database (for example Supabase or Cloudflare D1, both with free plans). Home Base then gets a "Sync" button that pulls new bookings and pushes job updates when you have signal.
2. **Lighter middle step:** if the site builder can email each new booking, Home Base could read a pasted or forwarded booking and fill in a job.
Sync would always be on request. The app keeps working offline either way.

## Files
- `index.html`, `app.css`, `app.js`: the app
- `sw.js`: offline cache (bump `VERSION` there whenever a file changes)
- `manifest.webmanifest`, `icons/`: home screen name and icon
- `netlify.toml`: tells Netlify to publish this folder as is
