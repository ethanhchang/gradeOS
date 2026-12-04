# GradeOS

A local-first grade analysis app for SRVUSD students. Import your Infinite Campus grades, check that the math matches, and explore what-if scenarios, heatmaps, simulated forecasts and target plans — all on your own computer.

> GradeOS is an independent student tool. It is not affiliated with SRVUSD, ClassLink, Microsoft or Infinite Campus, and it does **not** claim FERPA compliance (no compliance review has been performed).

## Quick start

Requirements: Node.js 20+.

```bash
npm run setup        # install dependencies + create the local SQLite database
npm run dev          # http://localhost:3000
```

Choose **Try demo data** on the start page to explore with clearly-labelled sample grades, or go to **Import & Sync**.

To use **Connect** (sign in through a real browser window), install Playwright's Chromium once:

```bash
npx playwright install chromium
```

Production build: `npm run build && npm start`.

## Website version (use it on any device)

GradeOS can also run as a website in **browser-only mode**. Grades are stored only in each visitor's browser and are never sent to the server: files are parsed in the browser, the API is switched off, and a Content Security Policy only lets the page talk to its own site.

Deploy free on Vercel:

1. Sign in at https://vercel.com with your GitHub account.
2. **Add New → Project**, import this repository, and click **Deploy** (no settings needed — browser-only mode turns on automatically on Vercel).
3. Open the `….vercel.app` link on any device. On a phone, use **Share → Add to Home Screen** to open it like an app.

To build browser-only mode anywhere else: `GRADEOS_HOSTED=1 npm run build`.

Differences from the computer version:
- **Bookmark import instead of Connect.** Import → Infinite Campus shows a **GradeOS Import** button to drag to your bookmarks bar. Sign in to Infinite Campus as usual and click the bookmark: it reads your grades from your own signed-in tab (same data the portal shows, same requests the page itself makes) and hands them to the GradeOS tab with `postMessage`. GradeOS accepts the data only from an `https://….infinitecampus.org` page that opened it, and shows a preview before saving. If the hand-off is blocked, the bookmark downloads `gradeos-infinite-campus.json` to import on the JSON tab. Like Connect, it uses Infinite Campus portal endpoints that have not been verified against SRVUSD.
- **Each device keeps its own copy.** Use backup/restore to move data. Clearing the browser's site data deletes it.

## Getting your grades in

| Method | How |
| --- | --- |
| Connect | Opens a visible browser at SRVUSD ClassLink. **You** sign in with Microsoft (and MFA) yourself; GradeOS waits, then reads the grade pages you can see and closes the browser. Nothing you type is captured. |
| HTML | In Infinite Campus, open Grades, save the page (`Ctrl+S`, "Webpage, HTML only"), then drop the file in. A preview is shown before anything is saved. |
| CSV / JSON | Download a template from the Import page, fill it, upload. |
| Manual | Create classes, categories and assignments by hand. |
| Backup | Restore a GradeOS JSON backup from Settings → Export & backup. |

Every import shows a preview with warnings (duplicate rows, weights not summing to 100, unparsed scores, reported-vs-computed grade mismatches) and lets you merge or replace. A grade snapshot is recorded on each import.

## Features

- **Dashboard** — estimated GPA (unweighted/weighted), class cards with trend sparklines, recorded performance timeline, grade distribution, category performance, descriptive insights.
- **Class workspace** — category breakdown, assignment list (sort, filter, group), score editor whose earned / possible / percent / slider stay in sync, hypothetical assignments, per-class grading settings, verification against the grade Infinite Campus reports.
- **What-if layer** — edits never modify imported data. They live in scenarios (a "Scratchpad" scenario is created automatically on your first edit). Undo/redo with grouped slider drags.
- **Grade Heatmap** — every combination of scores on two assignments, with letter contours, target boundary, keyboard navigation, click-to-apply and PNG export.
- **Target Planner** — the minimum score needed on future work (exact bisection on the real grading rules), alternatives, and a uniform-score table.
- **Simulator** — scenario management, side-by-side comparison of up to three scenarios, per-scenario calculation settings, and a **Monte Carlo Grade Forecast** (clearly labelled as a simulation of your assumptions, not a prediction).
- **Grade History** — recorded snapshots per class and category; comparisons between snapshots, current grades and scenarios. With fewer than two snapshots, a timeline reconstructed from due dates is shown and labelled as an approximation.
- **Assignments** — every assignment across classes, virtualized for large collections.
- **Settings** — theme, accent, motion, grade scale editor, GPA rules, precision, sliders, dashboard sections, exports (JSON, CSV, PDF), privacy controls and data deletion.
- **Command palette** (`Ctrl/⌘ K`) and shortcuts: `Ctrl/⌘ Z` / `Shift+Z` undo/redo, `Ctrl/⌘ Shift A` add hypothetical, `Ctrl/⌘ Shift R` back to actual grades, `Alt+1…8` navigate, `[` toggle sidebar.

## Grading math

Implemented in `src/lib/calculations/` and covered by unit tests.

- **Weighted categories**: category average = Σearned / Σpossible; course = Σ(avg × weight) / Σ(weights of categories with graded work) — the redistribution Infinite Campus documents. A "raw" policy (no renormalization) is available per class.
- **Total points**: Σearned / Σpossible.
- **Rules**: drop-lowest (by percentage, as Infinite Campus documents it, or an "optimal" mode), extra-credit categories and assignments, excluded categories/assignments, exempt work, assignment multipliers, optional rounding before letter lookup.
- **Missing work** is *not* counted as zero unless you set that class's missing-work policy to "count as zero".
- **Letter scale**: the default (A ≥ 93, A- ≥ 90, …) is an example. Edit it in Settings or per class to match your teachers' syllabi.
- **GPA** is always an estimate from configurable rules (whole-letter or ± points, Honors/AP bonus, cap). SRVUSD's official GPA policy is not assumed.

## Privacy & security

- Data stays on your computer: browser `localStorage` plus a SQLite file at `prisma/data/gradeos.db` (outside the served `public/` directory; git-ignored).
- Never stored: school/Microsoft passwords, MFA codes, authentication cookies. Login happens in a separate, non-persistent browser context that is closed after import or after 10 minutes; cookies never reach the app's frontend.
- The API answers only loopback requests, requires a custom client header, and rejects cross-origin mutations. Payloads are validated with Zod.
- Imported HTML is parsed with an inert parser (no scripts run, no resources load); text is sanitized; uploads are size-limited. CSV exports are protected against formula injection.
- No analytics, no third-party requests with your data. Academic details are not logged.
- Settings → Privacy & data lets you disconnect the sign-in session, delete imported classes, or clear everything (browser storage and database).

## Known limitations

- **Connect** needs a desktop session that can show a browser window (it reports a clear error on a headless machine). After sign-in it reads Infinite Campus portal data endpoints the page itself uses; these endpoints are undocumented and **unverified against SRVUSD's live instance**, so if they fail GradeOS falls back to reading the visible page HTML. If both fail, use the HTML import.
- The HTML importer targets common Infinite Campus layouts and generic tables; unusual layouts may need CSV.
- Grade scales and GPA rules are user-configured, not fetched from the district.
- History only contains snapshots recorded by GradeOS; earlier history is never fabricated.

## Development

```bash
npm run typecheck
npm run lint
npm test             # Vitest unit + component tests
npm run test:e2e     # Playwright (starts a dev server on :3100, or reuses one)
```

Project layout: `src/app` (routes + API), `src/components`, `src/lib/{calculations,import,sync,export,validation,database}`, `src/stores` (Zustand), `prisma/` (schema + migrations), `tests/{unit,component,e2e}`.

## Sources

- SRVUSD Campus Student / Parent FAQ (srvusd.net) and SRVUSD IT Help login article (ithelp.srvusd.net) — ClassLink → Microsoft sign-in flow.
- Infinite Campus Knowledge Base, grading categories — weight redistribution, drop-lowest by percentage, excluded categories.
