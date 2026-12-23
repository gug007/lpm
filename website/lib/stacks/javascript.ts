import { STACK_PROBLEMS } from "./problems";
import type { StackCopy } from "./types";

const GROUP = "JavaScript and TypeScript";

export const JAVASCRIPT_STACKS: StackCopy[] = [
  {
    slug: "nextjs",
    name: "Next.js",
    group: GROUP,
    title: "Run a Next.js app locally, one click to start",
    metaTitle: "Run Next.js Locally: Dev Server in One Click",
    description:
      "Add a Next.js folder and lpm writes its dev server for you: pnpm, npm, yarn or bun, port 3000, and a copy on its own port for each AI agent.",
    intro:
      "Add the folder and lpm finds `next dev` in your `package.json`, runs it through the package manager you lock, and knows it serves port 3000. Start it with a click, open it in the browser, and run a copy beside it for each agent.",
    reads: [
      "The `dev` script in `package.json` (else `start` or `serve`).",
      "The package manager from `packageManager`, else the lockfile: `pnpm-lock.yaml` here.",
      "The `next` dependency, which names the service `web` and gives it port 3000. A port in the script, like `next dev -p 3001`, wins.",
    ],
    copies:
      "Next.js reads `PORT` by itself, so turning on Give each copy its own ports is all it takes.",
    actions: `actions:
  lint: pnpm lint
  build: pnpm build`,
    keywords: ["run next.js locally", "next.js dev server", "next dev port 3000", "next.js local development"],
  },
  {
    slug: "vite",
    name: "Vite",
    group: GROUP,
    title: "Run a Vite app locally, React, Vue or Svelte",
    metaTitle: "Run a Vite Dev Server Locally in One Click",
    description:
      "lpm reads your package.json and writes the Vite dev server as a service on port 5173, run with the package manager your repo locks.",
    intro:
      "Whatever you render with, a Vite app is a `dev` script and the `vite` package. lpm turns that into a service on port 5173, so it starts with a click and opens in the browser from the sidebar.",
    reads: [
      "The `dev` script in `package.json`.",
      "`package-lock.json`, so the command is `npm run dev`.",
      "The `vite` dependency, which makes it `web` on Vite's port, 5173. Meta-frameworks that run on Vite, like SvelteKit or React Router, are matched first.",
    ],
    copies:
      "Vite doesn't read `PORT`. Change the command to `npm run dev -- --port $PORT --strictPort` and turn on Give each copy its own ports.",
    actions: `actions:
  build: npm run build
  lint: npm run lint`,
    keywords: ["run vite locally", "vite dev server", "vite port 5173", "react vite local development"],
    problems: STACK_PROBLEMS.vite,
  },
  {
    slug: "react-router",
    name: "React Router",
    group: GROUP,
    title: "Run a React Router or Remix app locally",
    metaTitle: "Run React Router (Remix) Locally in One Click",
    description:
      "lpm finds react-router dev in your package.json and writes it as a service on port 5173, ready to start, open and copy for each agent.",
    intro:
      "React Router's framework mode, which Remix became, runs `react-router dev` on Vite. lpm reads that from `package.json` and gives you a service on port 5173 you can start, stop and restart without a terminal.",
    reads: [
      "The `dev` script in `package.json`.",
      "The `@react-router/dev` dependency, which names it `web` on port 5173. An older Remix app with `@remix-run/dev` is found too.",
    ],
    copies:
      "Change the command to `npm run dev -- --port $PORT` and turn on Give each copy its own ports.",
    actions: `actions:
  typecheck: npm run typecheck
  build: npm run build`,
    keywords: ["run remix locally", "react router dev", "react router framework mode", "remix dev server"],
  },
  {
    slug: "nuxt",
    name: "Nuxt",
    group: GROUP,
    title: "Run a Nuxt app locally with one click",
    metaTitle: "Run Nuxt Locally: Dev Server in One Click",
    description:
      "Add a Nuxt folder and lpm writes nuxt dev as a service on port 3000, run with bun, pnpm, yarn or npm, whichever your repo uses.",
    intro:
      "lpm reads `nuxt dev` from `package.json`, sees `bun.lock`, and writes `bun run dev` on port 3000. The service shows in the sidebar with its own log tab.",
    reads: [
      "The `dev` script in `package.json`.",
      "`bun.lock`, so the command runs through bun.",
      "The `nuxt` dependency, which makes it `web` on port 3000.",
    ],
    copies:
      "Nuxt's dev server reads `PORT`, so turn on Give each copy its own ports.",
    actions: `actions:
  build: bun run build
  generate: bun run generate`,
    keywords: ["run nuxt locally", "nuxt dev server", "nuxt bun", "nuxt local development"],
  },
  {
    slug: "sveltekit",
    name: "SvelteKit",
    group: GROUP,
    title: "Run a SvelteKit app locally with one click",
    metaTitle: "Run SvelteKit Locally: Dev Server in One Click",
    description:
      "lpm reads your SvelteKit package.json and writes vite dev as a service on port 5173, run with pnpm, npm, yarn or bun.",
    intro:
      "A SvelteKit app runs `vite dev`, and lpm knows the `@sveltejs/kit` dependency makes it a web app on port 5173. Add the folder, press Start, and open it from the sidebar.",
    reads: [
      "The `dev` script in `package.json`.",
      "`pnpm-lock.yaml`, so the command is `pnpm dev`.",
      "The `@sveltejs/kit` dependency, which makes it `web` on port 5173.",
    ],
    copies:
      "Change the command to `pnpm dev --port $PORT --strictPort` and turn on Give each copy its own ports.",
    actions: `actions:
  check: pnpm check
  build: pnpm build`,
    keywords: ["run sveltekit locally", "sveltekit dev server", "svelte vite dev", "sveltekit local development"],
  },
  {
    slug: "astro",
    name: "Astro",
    group: GROUP,
    title: "Run an Astro site locally with one click",
    metaTitle: "Run Astro Locally: Dev Server in One Click",
    description:
      "Add an Astro folder and lpm writes astro dev as a service on port 4321, ready to start, open in the browser and copy for each agent.",
    intro:
      "lpm reads `astro dev` from `package.json` and knows Astro serves port 4321, so the service it writes opens the right page the first time.",
    reads: [
      "The `dev` script in `package.json`.",
      "`package-lock.json`, so the command is `npm run dev`.",
      "The `astro` dependency, which makes it `web` on port 4321.",
    ],
    copies:
      "Astro doesn't read `PORT`. Change the command to `npm run dev -- --port $PORT` and turn on Give each copy its own ports.",
    actions: `actions:
  check: npx astro check
  build: npm run build`,
    keywords: ["run astro locally", "astro dev server", "astro port 4321", "astro local development"],
    problems: STACK_PROBLEMS.astro,
  },
  {
    slug: "angular",
    name: "Angular",
    group: GROUP,
    title: "Run an Angular app locally with one click",
    metaTitle: "Run Angular Locally: ng serve in One Click",
    description:
      "lpm finds ng serve in your package.json and writes it as a service on port 4200, so the Angular dev server starts with a click.",
    intro:
      "Angular projects start with `ng serve` behind the `start` script. lpm runs it as `npm start`, knows it serves port 4200, and keeps its output in a tab you can search.",
    reads: [
      "The `start` script in `package.json`, used when there's no `dev` script.",
      "The `@angular/core` dependency, which makes it `web` on port 4200.",
    ],
    copies:
      "Change the command to `npm start -- --port $PORT` and turn on Give each copy its own ports.",
    actions: `actions:
  test: npm test
  build: npm run build`,
    keywords: ["run angular locally", "ng serve", "angular port 4200", "angular dev server"],
  },
  {
    slug: "express",
    name: "Express",
    group: GROUP,
    title: "Run an Express API locally with one click",
    metaTitle: "Run an Express or Node API Locally in One Click",
    description:
      "lpm reads your Express package.json and writes the dev script as an api service. The same works for Fastify, Koa, Hono and Elysia.",
    intro:
      "A Node API is whatever its `dev` script says. lpm runs it through your package manager and names it `api` because of the `express` dependency. Fastify, Koa, Hono, Hapi and Elysia are named the same way.",
    reads: [
      "The `dev` script in `package.json`, here `node --watch src/index.js`.",
      "The `express` dependency, which names the service `api`.",
      "No port: Express has no usual one. Add `port:` once you know it, or put `PORT=4000` in the script and lpm reads it.",
    ],
    copies:
      "Listen on `process.env.PORT`, add the service's `port`, and turn on Give each copy its own ports: each copy then starts with its own `PORT`.",
    actions: `actions:
  test: npm test
  lint: npm run lint`,
    keywords: ["run express locally", "node api dev server", "express local development", "fastify hono dev"],
  },
  {
    slug: "nestjs",
    name: "NestJS",
    group: GROUP,
    title: "Run a NestJS API locally in watch mode",
    metaTitle: "Run NestJS Locally: start:dev in One Click",
    description:
      "lpm picks NestJS's start:dev script over start, so the API runs in watch mode on port 3000 as soon as you press Start.",
    intro:
      "Nest's `start` script runs once; `start:dev` watches. lpm picks `start:dev`, names the service `api` and gives it Nest's port, 3000.",
    reads: [
      "The `start:dev` script in `package.json`, chosen over `start`.",
      "The `@nestjs/core` dependency, which makes it `api` on port 3000.",
    ],
    copies:
      "Nest's starter already listens on `process.env.PORT ?? 3000`, so turn on Give each copy its own ports.",
    actions: `actions:
  test: npm test
  e2e: npm run test:e2e`,
    keywords: ["run nestjs locally", "nest start:dev", "nestjs watch mode", "nestjs local development"],
  },
  {
    slug: "turborepo",
    name: "Turborepo",
    group: GROUP,
    title: "Run a Turborepo monorepo, one service per app",
    metaTitle: "Run a Turborepo or pnpm Monorepo Locally",
    description:
      "lpm reads your pnpm or npm workspace and writes one service per app, with its folder and port, instead of one turbo dev that runs everything.",
    intro:
      "`turbo dev` starts every app in one stream of output. lpm reads the workspace instead and writes a service for each app that has a dev script, each with its own folder, port and log, so you can restart the API without touching the web app.",
    reads: [
      "The members of `pnpm-workspace.yaml` (or `workspaces` in `package.json`).",
      "Each member's own `dev` script and framework. `packages/ui` has none, so it's left out.",
      "The root `turbo dev` script, which is dropped once the members turn up services, so nothing starts twice.",
    ],
    copies:
      "Use `$PORT` in each app's dev script (Next.js reads it by itself), then turn on Give each copy its own ports.",
    actions: `actions:
  build: pnpm turbo build
  lint: pnpm turbo lint`,
    keywords: ["run turborepo locally", "turbo dev alternative", "pnpm monorepo dev", "monorepo local development"],
  },
];
