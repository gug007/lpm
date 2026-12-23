// What the tools print when they won't start, each message copied from the
// tool's own source or a real run, checked on December 23, 2026.
// Text in `backticks` renders as code.
export type StackProblem = {
  title: string;
  message?: string;
  body: string;
  fix?: string;
};

export const STACK_PROBLEMS = {
  fastapi: [
    {
      title: "uvicorn can't find your app module",
      message:
        'Error loading ASGI app. Could not import module "main".',
      body: "uvicorn looks for the module in the folder you run it from. If the app lives in `app/main.py`, write the path with dots and run it from the folder above `app`. For a `src` layout, add `--app-dir src`.",
      fix: "uv run uvicorn app.main:app --reload",
    },
    {
      title: "The module loads, but the app isn't in it",
      message:
        'Error loading ASGI app. Attribute "app" not found in module "main".',
      body: "The part after the colon has to match your variable. For `api = FastAPI()`, that's `main:api`. If a function builds the app, name the function and add `--factory`.",
      fix: "uv run uvicorn main:create_app --factory --reload",
    },
    {
      title: "Port 8000 is taken",
      message: "[Errno 48] Address already in use",
      body: "On Linux it's `[Errno 98]`. Usually an earlier uvicorn is still running in another terminal. Stop that one, or start this one on another port.",
      fix: "uv run uvicorn app.main:app --reload --port 8001",
    },
    {
      title: "Python can't find FastAPI",
      message: "ModuleNotFoundError: No module named 'fastapi'",
      body: "The packages are in a virtual environment and the command ran outside it. `uv run`, `poetry run` or `pipenv run` in front of the command uses the right one, with nothing to activate. `command not found: uvicorn` has the same cause.",
      fix: "uv add fastapi uvicorn\nuv run uvicorn app.main:app --reload",
    },
    {
      title: "It stops on a form or an upload",
      message: 'Form data requires "python-multipart" to be installed.',
      body: "FastAPI needs one more package to read `Form` and `File` parameters, and it checks as the app starts. Add it and start again.",
      fix: "uv add python-multipart",
    },
  ],
  vite: [
    {
      title: "Vite opens on 5174 instead of 5173",
      message: "Port 5173 is in use, trying another one...",
      body: "Another dev server already has 5173, so Vite takes the next free port, and the tab you had open still shows the other app. Stop the other server, or add `--strictPort` so Vite stops with an error instead of moving.",
      fix: "npm run dev -- --strictPort",
    },
    {
      title: "An import can't be found",
      message:
        'Failed to resolve import "./Button" from "src/App.jsx". Does the file exist?',
      body: "Either a package isn't installed yet, or the path is wrong. Check the letter case too: `./button` can find `Button.jsx` on a Mac and fail on Linux.",
      fix: "npm install",
    },
    {
      title: "The page is blocked on a tunnel or a custom domain",
      message: 'Blocked request. This host ("app.example.com") is not allowed.',
      body: "Vite only answers names it knows. Add the name to `server.allowedHosts` in `vite.config.js`.",
      fix: 'server: { allowedHosts: ["app.example.com"] }',
    },
    {
      title: "An environment variable is undefined",
      body: "Only names that start with `VITE_` reach your code, as `import.meta.env.VITE_API_URL`. Vite reads `.env` files when it starts, so restart it after a change.",
    },
    {
      title: "Your phone can't open the page",
      body: "Vite listens on this computer only. Add `--host` and it prints a second address, on your network, to open on the phone.",
      fix: "npm run dev -- --host",
    },
  ],
  astro: [
    {
      title: "A React, Vue or Svelte component won't render",
      message:
        "Unable to render `Counter`.\n\nNo valid renderer was found for the `.jsx` file extension.",
      body: "Astro needs the integration for that framework. `astro add` installs it and adds it to `astro.config.mjs`. Use `vue` or `svelte` in place of `react`.",
      fix: "npx astro add react",
    },
    {
      title: "The component shows up, but clicking does nothing",
      body: "Astro sends a component as plain HTML unless you ask for its JavaScript. Add a `client:` directive: `client:load` runs it right away, and `client:visible` waits until it's on screen.",
      fix: "<Counter client:load />",
    },
    {
      title: "A dynamic page like [slug].astro fails",
      message:
        "`getStaticPaths()` function is required for dynamic routes. Make sure that you `export` a `getStaticPaths()` function from your dynamic route.",
      body: "Astro builds every page ahead of time, so it needs the list of slugs. Export `getStaticPaths()` from the page, or set `export const prerender = false;` to render it on each request.",
    },
    {
      title: "A content collection comes back empty",
      message:
        'The collection "blog" does not exist or is empty. Please check your content config file for errors.',
      body: "Collections are defined in `src/content.config.ts`. Check the name there, and that the `base` folder and `pattern` in `glob()` match where your files are.",
      fix: "loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' })",
    },
    {
      title: "The site isn't on port 4321",
      body: "When 4321 is taken, Astro moves to the next free port and prints the new address. Often an earlier `astro dev` is still running. To open the site from a phone, add `--host`.",
      fix: "npm run dev -- --host",
    },
  ],
  tauri: [
    {
      title: "It waits for a frontend that never answers",
      message:
        "Waiting for your frontend dev server to start on http://localhost:1420/...",
      body: "Tauri tries for three minutes, then gives up. In `src-tauri/tauri.conf.json`, `beforeDevCommand` has to start your frontend, and the port in `devUrl` has to be the one it serves.",
      fix: '"build": {\n  "beforeDevCommand": "npm run dev",\n  "devUrl": "http://localhost:1420"\n}',
    },
    {
      title: "Port 1420 is taken",
      message: "Error: Port 1420 is already in use",
      body: "Tauri's starter template fixes the port, so a second copy can't move to another one. Close the earlier `tauri dev`. If it left a process behind, this finds it on a Mac or Linux:",
      fix: "lsof -i :1420",
    },
    {
      title: "Tauri doesn't see a project here",
      message:
        "Couldn't recognize the current folder as a Tauri project. It must contain a `tauri.conf.json`, `tauri.conf.json5` or `Tauri.toml` file in any subfolder.",
      body: "Run the command from the folder that holds `package.json`, with `src-tauri` inside it. To add Tauri to a web app that doesn't have it yet, run `tauri init` there.",
      fix: "npm run tauri init",
    },
    {
      title: "Rust isn't installed",
      message:
        "failed to run command cargo metadata --no-deps --format-version 1: No such file or directory (os error 2)",
      body: "Tauri builds the app with Rust. Install it with rustup, then open a new terminal so it finds `cargo`.",
      fix: "curl --proto '=https' --tlsv1.2 https://sh.rustup.rs -sSf | sh",
    },
    {
      title: "The first build fails on Linux",
      body: "Tauri draws its window with the system's web view, which needs development packages. On Debian and Ubuntu, this installs them; Tauri's prerequisites page has the list for other distributions.",
      fix: "sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \\\n  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev",
    },
  ],
  dotnet: [
    {
      title: "The port in the launch profile is taken",
      message:
        "Failed to bind to address http://127.0.0.1:5154: address already in use.",
      body: "Another run of the app is often still going. Stop it, or change `applicationUrl` in `Properties/launchSettings.json`. For a single run, pass a different address.",
      fix: "dotnet run --urls http://localhost:5200",
    },
    {
      title: "HTTPS won't start without a certificate",
      message:
        "Unable to configure HTTPS endpoint. No server certificate was specified, and the default developer certificate could not be found or is out of date.",
      body: "Create the developer certificate once and trust it. If you only need `http` on your own computer, start the `http` launch profile instead.",
      fix: "dotnet dev-certs https --trust",
    },
    {
      title: "The repo asks for another SDK",
      message: "A compatible .NET SDK was not found.",
      body: "`global.json` pins an SDK version you don't have, and the lines under the error name it. List the ones you have, then install that version or ask for one you do have.",
      fix: "dotnet --list-sdks",
    },
    {
      title: "Hot reload stops to ask a question",
      message:
        "Do you want to restart your app - Yes (y) / No (n) / Always (a) / Never (v)?",
      body: "Some edits can't be applied while the app runs, so `dotnet watch` asks before it restarts. Add `--non-interactive` and it restarts without asking.",
      fix: "dotnet watch --non-interactive run",
    },
  ],
} satisfies Record<string, StackProblem[]>;
