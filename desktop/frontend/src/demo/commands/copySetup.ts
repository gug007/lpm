import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { wait } from "../wait";
import { setupScriptOf } from "./copyScripts";
import { project, changed, type Project } from "./state";

const LINE_MS = 700;

const INSTALL = "pnpm install";
const INSTALLED = [
  "Lockfile is up to date, resolution step is skipped",
  "Progress: resolved 1284, reused 1284, downloaded 0",
  "Packages: +1284",
  "Progress: resolved 1284, reused 1284, downloaded 0, added 1284, done",
  "Done in 4.1s",
];

const printed = new Map<string, { text: string; read: boolean; stopped: boolean }>();

// Installs a new copy's packages and runs its original's setup script, as far as the
// sidebar and the bar above it can tell.
export async function setUpCopy(copy: Project, reinstallDeps: boolean): Promise<void> {
  const script = setupScriptOf(copy.name);
  const commands = [reinstallDeps && INSTALL, script].filter((c): c is string => !!c);
  if (commands.length === 0) return;
  const out = { text: "", read: false, stopped: false };
  const startedAt = Date.now();
  printed.set(copy.name, out);
  for (const command of commands) {
    copy.setup = { command, startedAt };
    changed();
    for (const line of [`$ ${command}`, ...(command.includes("install") ? INSTALLED : ["Done"])]) {
      out.text += `${line}\n`;
      if (out.read) {
        out.read = false;
        emitEvent("copy-setup-output", { name: copy.name });
      }
      await wait(LINE_MS);
      if (out.stopped) break;
    }
    if (out.stopped) break;
  }
  printed.delete(copy.name);
  copy.setup = undefined;
  changed();
  if (out.stopped) throw new Error(`Setup was stopped in ${copy.label ?? copy.name}`);
}

export const copySetupCommands: CommandMap = {
  copy_setup_output: ({ name }) => {
    const out = project(String(name)) && printed.get(String(name));
    if (!out) return null;
    out.read = true;
    return out.text;
  },
  stop_copy_setup: ({ name }) => {
    const out = printed.get(String(name));
    if (out) out.stopped = true;
    return null;
  },
};
