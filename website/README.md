# lpm.cx

The Next.js site for lpm: the homepage, docs, changelog, lessons and comparison
pages. It deploys to Vercel.

## Run it

```bash
pnpm install
npm run dev
```

`npm run dev` starts the site on http://localhost:3000 (set `PORT` for another
port). The first time, it builds the demo app into `public/demo-app` before
starting, installing `desktop/frontend`'s dependencies if they are missing.

## The demos

Every interactive demo on the site is the desktop app's own UI in an iframe.
`desktop/frontend/src/demo` answers its commands from sample data in memory and
plays each page's tour against the real UI. `npm run dev` builds it only when
`public/demo-app` is missing, so after changing the desktop UI or the demo,
rebuild it with `npm run demo-app`. `npm run build` always rebuilds it.

## Scripts

- `npm run dev`: the site, building the demo app first if it's missing
- `npm run build`: run the two checks below, rebuild the demo app, then
  `next build`
- `node scripts/check-config-docs.mjs`: fail when the app's config schema has a
  key that `components/config` doesn't document
- `node scripts/check-fact-dates.mjs`: warn about facts on other tools that were
  last checked more than 30 days ago
- `npm run demo-app`: rebuild `public/demo-app` only
- `npm run lint`: ESLint
- `npm run sitemap:dates`: write each page's last change from git into
  `lib/sitemap-dates.json`. Run it last, before you commit a change to a page:
  the Website workflow runs it with `--check` and fails when a date is more than
  four days behind
- `node scripts/import-lesson-transcripts.mjs`: copy each lesson's captions into
  `lib/lesson-transcripts.json`
- `node scripts/import-cli-help.mjs`: copy the lpm CLI's help into
  `lib/cli-reference.json` for `/docs/cli`. Rerun after changing the CLI's
  commands or flags
- `node scripts/import-shortcuts.mjs`: copy the desktop app's shortcuts from
  `desktop/frontend/src` into `lib/shortcuts-reference.json` for
  `/docs/shortcuts`. Rerun after changing `builtinShortcuts.ts` or `hotkeys.ts`
- `node scripts/check-rival-facts.mjs`: check that the pages `lib/rival-facts.ts`
  quotes still say what its facts rest on. The Rival facts workflow runs it every
  Monday and opens an issue when one doesn't

## Where things are

- `app/`: one folder per route
- `components/home/`: the homepage, including the demo frame and its tours
  (`tour.ts`)
- `components/config/` and `components/docs/`: the docs
- `/changelog`: each GitHub release's notes, which `scripts/release.sh` has
  Claude write into the tag; `lib/changelog.json` holds older releases' notes
