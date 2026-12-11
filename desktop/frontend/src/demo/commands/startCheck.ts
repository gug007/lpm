import type { StartFix, StartItem } from "../../types";
import type { CommandMap } from "../backend";
import { changed, project } from "./state";

// What a sample project is missing before it can start, worded as the Mac words
// it (startcheck/find.rs). Every sample project has all it needs, so nothing
// here holds a start back until stageStartCheck says otherwise.
const INSTALL_MS = 3000;

const SAMPLES: Record<StartItem["kind"], StartItem> = {
  packages: {
    id: "packages:",
    kind: "packages",
    title: "Packages aren't installed",
    detail: "web and api need them to run.",
    action: "Install",
    command: "npm install",
    started: false,
  },
  env: {
    id: "env:.env",
    kind: "env",
    title: "There's no .env file",
    detail: ".env.example is there to copy. Fill in your own values after.",
    action: "Create .env",
    command: null,
    started: false,
  },
  tool: {
    id: "tool:stripe",
    kind: "tool",
    title: "The Stripe CLI isn't installed",
    detail: "stripe needs stripe, which isn't in your PATH. Get it with: brew install stripe/stripe-cli/stripe",
    action: null,
    command: null,
    started: false,
  },
  database: {
    id: "database:postgres:5432",
    kind: "database",
    title: "Postgres isn't running",
    detail: "Your settings point at port 5432, and nothing answers there.",
    action: "Start Postgres",
    command: "docker compose up -d db",
    started: false,
  },
};

const missing = new Map<string, StartItem[]>();

export function stageStartCheck(name: string, kinds: StartItem["kind"][]): void {
  missing.set(name, kinds.map((kind) => ({ ...SAMPLES[kind] })));
}

function sorted(name: string, id: string): void {
  missing.set(name, (missing.get(name) ?? []).filter((item) => item.id !== id));
}

export const startCheckCommands: CommandMap = {
  check_start: ({ name }): StartItem[] => (missing.get(String(name)) ?? []).map((item) => ({ ...item })),
  fix_start_item: ({ name, id }): StartFix => {
    const key = String(name);
    const item = missing.get(key)?.find((i) => i.id === id);
    const p = project(key);
    if (!item || !p) throw new Error("That's sorted out already");
    if (item.kind === "env") {
      p.files[".env"] = "DATABASE_URL=postgres://localhost:5432/app\nSTRIPE_SECRET_KEY=\n";
      sorted(key, item.id);
      changed();
      return { command: null, cwd: null, open: ".env" };
    }
    item.started = true;
    setTimeout(() => sorted(key, item.id), INSTALL_MS);
    return { command: item.command, cwd: null, open: null };
  },
};
