import { STACK_PROBLEMS } from "./problems";
import type { StackCopy } from "./types";

export const APP_STACKS: StackCopy[] = [
  {
    slug: "expo",
    name: "Expo",
    group: "Apps and sites",
    title: "Run an Expo or React Native app's dev server",
    metaTitle: "Run Expo and React Native Locally in One Click",
    description:
      "lpm writes expo start as an app service on Metro's port, 8081, so the bundler for your React Native app starts with a click.",
    intro:
      "lpm sees `expo` in `package.json` and writes its `start` script as an `app` on Metro's port, 8081. It isn't mistaken for a website, even though Expo pulls in React DOM. A plain React Native app gets the same.",
    reads: [
      "The `start` script in `package.json`.",
      "The `expo` dependency (or `react-native`), which names it `app` on port 8081. Native apps are checked before web frameworks.",
    ],
    copies:
      "Change the command to `npm start -- --port $PORT` and turn on Give each copy its own ports.",
    actions: `actions:
  ios: npm run ios
  android: npm run android
  doctor: npx expo-doctor`,
    keywords: ["run expo locally", "expo start", "react native metro", "expo dev server"],
  },
  {
    slug: "flutter",
    name: "Flutter",
    group: "Apps and sites",
    title: "Run a Flutter app from a sidebar, not a terminal",
    metaTitle: "Run a Flutter App Locally in One Click",
    description:
      "lpm finds the Flutter SDK in your pubspec.yaml and writes flutter run as a service, with hot reload keys in its own terminal tab.",
    intro:
      "lpm reads `sdk: flutter` in `pubspec.yaml` and writes `flutter run`. It runs in a real terminal tab, so `r` and `R` still hot reload and hot restart.",
    reads: [
      "`sdk: flutter` in `pubspec.yaml`.",
      "No port: `flutter run` asks which device to use when there's more than one.",
    ],
    copies:
      "Each copy runs its own `flutter run`. Pick a different device or simulator in each, since there are no ports to clash.",
    actions: `actions:
  test: flutter test
  analyze: flutter analyze`,
    keywords: ["run flutter app", "flutter run", "flutter hot reload terminal", "flutter local development"],
  },
  {
    slug: "tauri",
    name: "Tauri",
    group: "Apps and sites",
    title: "Run a Tauri desktop app in dev mode",
    metaTitle: "Run a Tauri App Locally: tauri dev in One Click",
    description:
      "lpm writes tauri dev for your Tauri app instead of the bare Vite script, so the window and its frontend start together with a click.",
    intro:
      "A Tauri app's `dev` script only starts the frontend. lpm sees `@tauri-apps/cli` and writes `npm run tauri dev`, which starts that frontend and opens the app window.",
    reads: [
      "A `tauri` script and the `@tauri-apps/cli` dependency in `package.json`.",
      "`package-lock.json`, so the command is `npm run tauri dev` (`pnpm tauri dev` with pnpm).",
    ],
    copies:
      "The dev URL is fixed in `tauri.conf.json`, so copies run one at a time.",
    actions: `actions:
  build: npm run tauri build`,
    keywords: ["run tauri app", "tauri dev", "tauri local development", "tauri vite"],
    problems: STACK_PROBLEMS.tauri,
  },
  {
    slug: "hugo",
    name: "Hugo",
    group: "Apps and sites",
    title: "Run a Hugo site locally with drafts and live reload",
    metaTitle: "Run Hugo Locally: hugo server in One Click",
    description:
      "lpm finds your hugo.toml and writes hugo server -D on port 1313. Jekyll and MkDocs sites are found too.",
    intro:
      "lpm reads `hugo.toml` and writes `hugo server -D`, so drafts show and pages reload as you write. Jekyll sites get `bundle exec jekyll serve --livereload`, and MkDocs sites `mkdocs serve`.",
    reads: [
      "`hugo.toml` (or `hugo.yaml` or `hugo.json`). An older site with `config.toml` and `archetypes/` is found too.",
      "Hugo's port, 1313.",
    ],
    copies:
      "Add `--port $PORT` to the command and turn on Give each copy its own ports.",
    actions: `actions:
  build: hugo --minify`,
    keywords: ["run hugo locally", "hugo server", "jekyll serve", "mkdocs serve"],
  },
  {
    slug: "docker-compose",
    name: "Docker Compose",
    group: "Containers",
    title: "Run Docker Compose next to your app's own services",
    metaTitle: "Run Docker Compose Locally Next to Your App",
    description:
      "lpm writes docker compose up as a service, so your databases start with the app and their logs sit in a tab beside it.",
    intro:
      "When a folder has a Compose file, lpm adds `docker compose up` as a service beside whatever else it finds: Postgres and Redis start when you press Start and stop when you press Stop.",
    reads: [
      "`compose.yml`, `compose.yaml`, `docker-compose.yml` or `docker-compose.yaml`.",
      "It's added next to the app's own services, never instead of them.",
    ],
    copies:
      "lpm doesn't isolate containers, and a copy's `docker compose up` would ask for the same host ports. Keep the original's containers running and let every copy use them.",
    actions: `actions:
  logs:
    cmd: docker compose logs -f
    type: terminal
  down: docker compose down`,
    keywords: ["docker compose local development", "docker compose gui", "run postgres redis locally", "compose up mac"],
  },
];
