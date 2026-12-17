# FITFLOW


NOTES

- automaatne kalkulaator mis jagab paevad kalendrisse vottes arvesse tootatud lihasgruppi ja vaja minevat recoveryt





A premium, offline-first fitness app for iPhone, built as a **Progressive Web App (PWA)**.
There's no App Store, no account, no server and no subscription, so it costs **€0/month**.

- **Gym:** exercise library (44 exercises with instructions), multi-day plans (e.g. a 4-day split, each day with its own exercises and sets × reps × kg targets), a live workout logger with a rest timer, PRs, weekly volume and progressive-overload hints
- **Cardio:** running, walking, treadmill, cycling, elliptical, stairmaster and HIIT, with pace, speed, heart rate, estimated kcal and charts
- **AI Coach:** offline and rule-based. It suggests your next workout and rest days, explains exercises, gives overload targets and generates strength, hybrid and endurance programs
- **Progress:** weight, measurements, photos, strength and cardio trends, weekly and monthly stats, streaks
- **Recovery:** sleep, fatigue, soreness and resting HR feed a readiness estimate and rest-day advice
- **Nutrition:** calories, macros, water, a meal diary, custom foods and targets
- **Calendar, Profile and Settings:** export/import JSON and automatic local snapshots

Tech: React 19, Vite 8, TypeScript 7, Tailwind CSS 4, Dexie (IndexedDB), Recharts, Lucide, React Router, vite-plugin-pwa.

---

## 1. Run locally (Linux)

```bash
npm install          # first time only (.npmrc sets legacy-peer-deps — required)
npm run dev          # dev server → http://localhost:5173
```

Production build and preview, with the service worker and offline mode enabled:

```bash
npm run build        # type-check + build into dist/
npm run preview      # → http://localhost:4173
npm run typecheck    # TypeScript only
```

To try it on your iPhone over Wi-Fi before deploying, run `npm run dev -- --host`.
Then open `http://<your-PC-IP>:5173` in Safari. Note: the service worker and "install" need HTTPS,
so for offline mode and installing, use the GitHub Pages URL.

## 2. Publish for free on GitHub Pages

1. Create a free GitHub account if you don't have one.
2. Create a **new repository** on github.com, for example `fitflow`. It can be public or private;
   free accounts need **public** for Pages.
3. Push this folder:
   ```bash
   cd ~/fitflow
   git init
   git add .
   git commit -m "FITFLOW"
   git branch -M main
   git remote add origin https://github.com/<your-username>/fitflow.git
   git push -u origin main
   ```
4. On GitHub, open the repo → **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
5. Open the **Actions** tab. The *Deploy FITFLOW to GitHub Pages* workflow runs on every push to `main`.
   If the first run happened before step 4, click **Re-run all jobs**.
6. When it's green, your app is live at:
   **`https://<your-username>.github.io/fitflow/`**

The workflow sets the right sub-path automatically from the repository name.
If you rename the repo, it still works. A repo named `<username>.github.io` is served from `/`.
You don't need a domain.

## 2b. Or deploy for free on Render

The repo includes a **Render Blueprint** (`render.yaml`) for a free **Static Site**. There's no server and no database,
and it's served from the domain root.

1. Sign up at https://render.com with your GitHub account. It's free, and static sites need no credit card.
2. **New → Blueprint**. Connect GitHub if asked, then pick the `fitflow` repository. Render reads `render.yaml`.
3. Click **Apply**. Render runs `npm ci && npm run build` with Node 22 and `BASE_PATH=/`, then publishes `dist/`.
4. Your app is live at **`https://fitflow-xxxx.onrender.com`**. The exact URL is shown on the service page.

Alternative without the Blueprint: **New → Static Site** → pick the repo, then set
- Build Command: `npm ci && npm run build`
- Publish Directory: `dist`
- Environment: `NODE_VERSION=22`, `BASE_PATH=/`

What `render.yaml` configures:
- `sw.js`, `index.html` and the manifest are sent with `no-cache`, so installed iPhones pick up updates quickly.
- The hashed `/assets/*` files are cached forever.
- Basic security headers.
- A single-page-app fallback to `index.html`.

Every push to `main` redeploys automatically. Render and GitHub Pages can both run at the same time,
but each URL is a **separate install with separate data** on the phone, so pick one URL to install from.

## 3. Open it on iPhone

Open **Safari** on the iPhone and go to `https://<your-username>.github.io/fitflow/` (or your `onrender.com` URL).
Use Safari: on iOS, only Safari can add a web app to the Home Screen with full offline support.

## 4. Install: Safari → Share → Add to Home Screen

1. With FITFLOW open in Safari, tap the **Share** button (the square with an arrow).
2. Scroll down and tap **Add to Home Screen**.
3. Keep the name "FITFLOW" and tap **Add**.
4. Launch it from the new Home Screen icon. It opens full-screen with a dark splash screen and no browser bars.
   After the first load it works **without internet**.

## 5. Update the app

1. Change code locally, then `npm run build` to check it.
2. `git add . && git commit -m "..." && git push`. GitHub Actions redeploys automatically in 1–2 minutes.
3. On the iPhone, open FITFLOW. The service worker checks for a new version on launch and every hour.
   When it finds one, a banner says **"A new version of FITFLOW is available" → Update**.
   You can also use **Settings → Check for updates**. Your data is not touched by updates.

## 6. How data is stored and backed up

- **Where:** everything is stored in **IndexedDB** on the phone, through Dexie.js. Nothing is ever uploaded,
  and there's no account.
- **Persistence:** data survives refreshes, restarts and app updates. The app requests *persistent storage*,
  and Home Screen apps on iOS keep their data.
- **What deletes it:** removing the app from the Home Screen, or *Settings → Safari → Clear History and Website Data*
  (or *Advanced → Website Data*) on the iPhone. **Export before doing either.**
- **Automatic snapshots:** once a day, at launch or when the app goes to the background, FITFLOW saves a snapshot
  of your data inside the app. Photos are left out to save space. It keeps the last 7 by default. A snapshot is also
  taken automatically before every import or "erase all". You can restore or download them in **Settings → Automatic backups**.
  These snapshots protect against mistakes, but **not** against losing the phone or deleting the app.
- **Manual backup (recommended weekly):** **Settings → Export JSON**. On iPhone this opens the share sheet, so you can
  save to **Files / iCloud Drive**, AirDrop it to your PC, or email it to yourself. Photos are included unless you untick them.
- **Restore or move to a new phone:** **Settings → Import JSON**, then pick the file. It replaces the current data,
  after a safety snapshot.
- **Demo data:** six weeks of realistic sample data is loaded on first launch so every screen has something to show.
  Remove it with **Settings → Data → Delete demo data**. This only removes sample records, not anything you added.

## Notes and limitations

- Calorie burn, recovery score, e1RM and nutrition targets are **estimates**, and are labelled that way in the app.
  The coach only uses data you logged. It never invents measurements, and it is not medical advice.
- Built-in foods use typical reference values. Products vary, so check labels.
- Units are metric (kg, km, cm).
- iOS limits for web apps: there are no background push notifications for the rest timer.
  It beeps if the app is open, and the timer keeps correct time if you switch apps and come back.
- Icons and splash screens are generated by `npm run icons` (a pure Node script with no extra tools).

## Project structure

```
src/
  App.tsx               routes, boot (DB open, demo seed, auto-backup)
  coach/engine.ts       offline rule-based coach (next workout, overload, programs, chat)
  db/                   Dexie schema, types, exercise library, foods, seed, backup/export/import
  lib/                  date helpers, fitness math (e1RM, MET/Keytel kcal, recovery, streaks), session logic
  components/           UI kit, charts, rest timer, toasts/confirm, layout + nav + PWA update prompt
  pages/                Dashboard, gym/*, Cardio, Coach, Progress, Recovery, Nutrition, Calendar, Profile, Settings, More
public/                 icons, iOS splash screens, favicon
.github/workflows/      GitHub Pages deployment
```
