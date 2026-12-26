# Workout Tracker

A touch-first, offline-capable workout tracker designed for installation on an
iPhone Home Screen.

## Features

- Custom and template-guided workouts
- Rep ranges, per-set RIR, kilogram weights, and rest timers
- History-aware exact rep targets with transparent RIR-based progression
- Flexible ±5% load suggestions that can be matched to irregular machine steps
- Previous-two-session hints and estimated-strength progress charts
- Individually deletable templates and recorded workouts
- Private on-device IndexedDB storage
- JSON and CSV exports
- Installable PWA with offline app-shell caching
- Optional screen wake lock to prevent the display sleeping during workouts

## Development

```bash
npm install
npm run dev
```

Run the checks before publishing:

```bash
npm test
npm run lint
npm run build:pages
```

## Deployment

**GitHub Pages is the only deployment target for this project.**

- Push changes to `main` on `https://github.com/benjaminschn/workout-tracker`.
- The `Deploy Workout Tracker to GitHub Pages` workflow publishes the site to
  `https://benjaminschn.github.io/workout-tracker/`.
- Confirm that workflow succeeds after every deployment.
- Do not deploy this project with OpenAI Sites or another hosting provider.
- Do not create or restore `.openai/hosting.json`; it is intentionally ignored.

`npm run build` remains available as a Cloudflare-compatible build check, but it
is not the deployment path. The static GitHub Pages build is created with
`npm run build:pages`.

By default, workout data stays on this device. Each browser or
installed PWA keeps its own records on the device.

## Training tools

- **Home** shows Monday-based weekly totals, record performances and the
  least recently completed routine. Duration estimates use up to five recent
  sessions and fall back to planned rest plus 40 seconds per set.
- **Settings → Training goals & equipment** sets the weekly workout goal,
  primary muscles, weekly working-set goals, equipment and exercise notes.
  Enter one kg increment or a comma-separated list of available weights.
  Each working set counts once for the primary muscle.
- **Training blocks** start on the chosen local date. Use comma-separated
  weekly targets such as `3,2,1,0,D`. D halves planned sets (rounded up),
  targets four reps in reserve and uses about 85% of the starting load.
  Logged effort still uses the original 0, 1 and 2+ buckets. Clear the date
  to disable the plan. Normal template settings resume after the last week.
- **During a workout**, use the load controls for unfinished sets, generate
  warm-ups or expand equipment options to swap an exercise before its first
  completed set. Warm-ups are separate from work sets. Pair two exercises
  to alternate between them and rest after each round. Vibration requires
  browser support. Undo finish is available on the completion screen.
- **History → Calendar & sessions** filters by date and lets you correct
  completed sets. The charts use the latest eight performances. Records
  compare weight, reps and estimated strength against earlier sessions.
  Four estimates within 2% trigger a plateau hint. Four consecutive readings
  trending down by more than 5% overall trigger a recovery hint. These are
  simple estimates and depend on consistent logging.

## Backup and optional manual sync

Export JSON regularly, particularly before switching devices. Local saves are
queued and a failed initial read blocks automatic writes. An export reminder
appears after two weeks. Verify the file was actually saved by the browser.

Manual sync is off until you provide a private HTTPS file URL and choose
Upload or Download. Each operation transfers a full, unencrypted JSON
snapshot over TLS. Only use a trusted endpoint. There is no background sync
or automatic merging. Download previews counts before replacing local data.
Upload checks the current remote file before confirming replacement. The
server must support GET, conditional PUT (If-Match and If-None-Match),
strong ETags and CORS for these headers and methods, including exposing
ETag. A missing file should return 404. The optional bearer token is sent to
that endpoint and excluded from IndexedDB and backups.

## Mobile browser checks

Run `npm run build:pages` and `npm run preview:pages -- --host 127.0.0.1`.
In another terminal, run `npx playwright install chromium` then
`npm run test:mobile`, or set CHROMIUM to a system Chromium executable.
The test uses a throwaway profile, localhost port 4173 and a mock sync URL.
