import { recapWeekStart } from "../../components/recap/weeklyRecapModel";
import { normalizeAutoCleanup } from "../../autoCleanup";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import type { CommandMap } from "../backend";
import { wait } from "../wait";

let settings: Record<string, unknown> = {};

// The sample workspace opens on its first project with usage limits on; a
// fresh install opens on nothing.
export function seedSettings(selected?: string): void {
  settings = {
    theme: "dark",
    defaultProjectDirectory: "~/Projects",
    // A tour shouldn't be interrupted by Monday's recap toast.
    weeklyRecapToasted: recapWeekStart("last"),
    ...(selected
      ? {
          lastSelectedProject: selected,
          claudeLimitsEnabled: true,
          duplicateRunMode: "action",
          duplicateActionName: "codex",
        }
      : {}),
  };
}

export function keepsFinishedAgents(): boolean {
  return settings.keepFinishedAgents !== false;
}

export const autoCleanup = () => normalizeAutoCleanup(settings.autoCleanup);

export function selectedProject(): string | undefined {
  const name = settings.lastSelectedProject;
  return typeof name === "string" && name ? name : undefined;
}

// What a Mac's /System/Library/Sounds holds, for the sound pickers.
const SYSTEM_SOUNDS = [
  "Basso", "Blow", "Bottle", "Frog", "Funk", "Glass", "Hero",
  "Morse", "Ping", "Pop", "Purr", "Sosumi", "Submarine", "Tink",
];

let quickTerminalOn = false;
let openAtLogin = true;

const loginItem = () => ({ supported: true, enabled: openAtLogin, needsApproval: false });

export const settingsCommands: CommandMap = {
  // A web page has no banners of lpm's to show, and is in front itself.
  test_banner: async () => {
    await wait(5000);
    return "inFront";
  },
  banners_kept_off: () => null,
  load_settings: () => ({ ...settings }),
  list_system_sounds: () => [...SYSTEM_SOUNDS],
  save_settings: ({ s }) => {
    settings = { ...(s as Record<string, unknown>) };
    return null;
  },
  set_quick_terminal: ({ enabled }) => {
    quickTerminalOn = enabled === true;
    return { registered: quickTerminalOn, problem: null };
  },
  quick_terminal_status: () => ({ registered: quickTerminalOn, problem: null }),
  // A browser page has no webview zoom to set, so it stays drawn at 100%; the
  // browser's own zoom does the job here.
  set_interface_size: () => 1,
  quick_terminal_cwd: () => "~",
  hide_quick_terminal: () => null,
  keep_quick_terminal: () => ({ project: GLOBAL_TERMINALS_KEY, folder: null, replays: true }),
  login_item_state: () => loginItem(),
  login_item_set: ({ enabled }) => {
    openAtLogin = enabled === true;
    return loginItem();
  },
};
