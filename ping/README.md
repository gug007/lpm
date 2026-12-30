# lpm usage ping

Counts how many computers use the lpm desktop app each day, week and month,
without telling them apart, how far new installs get in their first days, and
why people who uninstall left. A Cloudflare Worker with a D1 database of daily
totals, served at `https://lpm-ping.lpm-share-relay.workers.dev`.

## How it works

- On the first window focus of each UTC day, lpm sends one
  `GET /ping?v=&os=&arch=&kind=&w=&m=&new=&cohort=&age=` (`dailyping.rs`). A headless
  Linux host sends one on each day it runs, with `kind=host`.
- There is no ID. The app decides the flags: `w=1` on its first ping of an ISO
  week, `m=1` on its first of a calendar month, `new=1` on its first ping ever,
  if lpm was installed in the last 3 days. `cohort` is the month lpm was
  installed.
- The Worker checks every field, then adds the ping to one row per day, version,
  OS, processor, kind, cohort, age and weeks (`migrations/`, `src/queries.ts`). The ping
  itself is not stored. The address it came from only keys a rate limit of 10 a
  minute, and logs are off.
- So daily users are the sum of `daily` for a day, weekly users the sum of
  `weekly` over Monday to Sunday, and monthly users the sum of `monthly` over a
  month. `test/counts.test.mjs` checks that those sums equal the number of
  distinct computers.

## First steps

- A ping also says `age`, how many days ago lpm was installed, as the lower end
  of a group: `0`, `1`, `2` (2–6), `7` (7–13), `14` (14–29) or `30` (30 or
  more). Installs from the day before and pings with `age=1` give how many came
  back the next day.
- An install that was new when its lpm began counting (`dailyping/steps.rs`)
  tracks six first steps: `adding` (opened Add project, picked one of its ways
  in, or tried to add a folder, a clone or an SSH project), `project` (added a
  project), `service` (started a project or service), `terminal` (typed in a
  terminal), `agent` (an AI agent ran in lpm) and `phone` (paired lpm Link).
  Its ping says the ones taken so far as `s=project,service`, an empty `s` when
  none, and older installs leave `s` out. `tracked` counts the pings that carry
  `s`.
- `adding` without `project` is mostly someone who tried and gave up. It also
  counts people who opened Add project to connect a computer, a server or a
  phone, but not those who used the buttons that go straight there.
- Most people who leave do it on the first day, before a second ping, so each
  step is also sent once, the moment it is taken: `GET /step?v=&os=&step=&age=`,
  added to the `steps` table. A step that can't go then waits for the next ping.

## Who keeps using it

- The first ping of a week also says `wk`, how many calendar weeks ago lpm was
  installed, as the lower end of a group: `0`, `1`, `2`, `3`, `4` (4–7) or `8`
  (8 or more). A computer says it once a week, so the pings with `wk=2` in a
  week are the computers that installed two weeks before and still use lpm. The
  week's other pings leave it out.
- "Still using it, by the week they installed" counts those, and shows only
  weeks that are over and in which at least 80% of installs said `wk`.
- "Coming back after installing, by week" also covers the weeks from before
  `wk`. Its next day and month 2 (4–7 weeks) are exact; its week 2 and weeks 3–4
  are estimates from `age`.
- Someone who stays on an older lpm that sends neither field is missed, so read
  every share as "at least".

## Why people left

The Windows uninstaller opens `lpm.cx/uninstalled` after it removes lpm
(`desktop/frontend/src-tauri/packaging/windows/hooks.nsh`). Nothing leaves that
page until the person picks a reason and presses Send; then it posts the reason,
an optional note, and the version and OS from its link to `POST /bye`. The
reason is added to the day's totals in `goodbyes`; a note is kept in
`goodbye_notes` with only the day, version, OS and reason, never the address.

The app only sends pings when it was built with `LPM_PING_URL` (the release
workflow takes it from the repository variable of that name) and while the
owner leaves Settings › General › Send daily usage ping on.

## Read the numbers

```sh
npx wrangler login
npm run report        # active computers, first steps, who came back and goodbyes
```

## Develop

```sh
npm install
npm run dev           # the Worker at http://127.0.0.1:8788, with a local database
npm run report -- --local
npm test
npm run typecheck
```

Build lpm with `LPM_PING_URL=http://127.0.0.1:8788/ping` to point it here. A
build with that setting pings on the first focus of each day, so to send another
one, delete `daily-ping.json` from its data folder and restart it.

## Deploy

Pushing a change under `ping/` to main deploys it (`.github/workflows/ping.yml`).
The repository's `CLOUDFLARE_API_TOKEN` (shared with `relay/`) needs D1 Edit on
the whole account and Individual Workers Editor on `lpm-ping`; without D1,
applying migrations fails with code 7403.
The first time, create the database and put its id in `wrangler.jsonc`:

```sh
npx wrangler login
npx wrangler d1 create lpm-ping
npm run deploy
```

Then set the repository variable `LPM_PING_URL` to
`https://lpm-ping.lpm-share-relay.workers.dev/ping`, and the next release starts
pinging. Without the variable, releases send nothing.

It runs on the account's free `workers.dev` address, for the same reason as
`relay/`: lpm.cx's DNS is on Vercel. The free plan takes 100,000 requests and
100,000 row writes a day, which is one ping per computer per day.
