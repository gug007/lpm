// The kinds of thing the Disk space page lists. src-tauri/src/disk/group.rs has the
// same ones, by the same names.

export type DiskGroupId =
  | "build"
  | "packages"
  | "strays"
  | "runs"
  | "caches"
  | "previews"
  | "docker"
  | "versions"
  | "leftovers"
  | "simulators"
  | "emulators"
  | "runtimes"
  | "android"
  | "recent"
  | "copies"
  | "idle"
  | "worktrees"
  | "folders";

export interface DiskGroup {
  id: DiskGroupId;
  // Whether lpm may pick from it by itself.
  safe: boolean;
  name: string;
  // What it's called in a sentence.
  word: string;
  text: string;
  // What goes with it for good.
  gone?: string;
  // What stops working until someone brings it back by hand.
  stops?: string;
  // Nothing needs it, so it doesn't come back and isn't missed.
  spare?: boolean;
  // Only one at a time, never all of it with one tick.
  single?: boolean;
  // Only some computers can have it, so it isn't named where none was found.
  notEverywhere?: boolean;
  // Its item says how much of it is how old, and by itself only the old part goes. One
  // that can't say, as with an older Docker or an older lpm there, waits for its owner.
  byAge?: boolean;
  // Never cleaned by itself: Android's tools don't say when they were last used, only
  // the page knows which copies are finished or unused, and lpm can't tell whose a build outside
  // your projects is.
  byHand?: boolean;
}

const SIMULATORS_GONE = "the simulators, with their apps and sign-ins.";

const LISTED: readonly (Omit<DiskGroup, "word"> & { word?: string })[] = [
  { id: "build", safe: true, name: "Build files", text: "Your next build makes them again" },
  { id: "runs", safe: true, name: "Old test runs", text: "Copies lpm made to run your tests" },
  { id: "caches", safe: true, name: "Download caches", text: "Kept to install faster" },
  {
    id: "previews",
    safe: true,
    name: "Simulator pictures",
    text: "Lock screen pictures, which iOS makes again. Apps and sign-ins stay",
    notEverywhere: true,
  },
  {
    id: "packages",
    safe: false,
    name: "Installed packages",
    text: "Installed again when you next start the project",
  },
  {
    id: "strays",
    safe: false,
    name: "Builds outside your projects",
    text: "Left by agents, tests or other work, and unchanged for a day. The next build there makes them again",
    byHand: true,
  },
  {
    id: "docker",
    safe: false,
    name: "Docker build cache",
    word: "Docker's build cache",
    text: "Your next image build takes longer. Images, containers and volumes stay",
    byAge: true,
  },
  {
    id: "versions",
    safe: false,
    name: "Old agent versions",
    text: "Cursor keeps them after it updates. The version you use stays",
    spare: true,
  },
  {
    id: "leftovers",
    safe: false,
    name: "Simulator recordings and logs",
    text: "More than a day old. Apps, sign-ins and settings stay",
    spare: true,
  },
  {
    id: "runtimes",
    safe: false,
    name: "Old iOS versions",
    text: "Their simulators weren't opened for over a month",
    stops: "simulators on those iOS versions, until you download the version again in Xcode.",
  },
  {
    id: "android",
    safe: false,
    name: "Unused Android parts",
    text: "No emulator or project in lpm uses them",
    stops: "builds that need those Android parts, until you download them again.",
    byHand: true,
  },
  {
    id: "simulators",
    safe: false,
    name: "Unused simulators",
    text: "Not opened for over a month. Can't be restored",
    gone: SIMULATORS_GONE,
  },
  {
    id: "emulators",
    safe: false,
    name: "Unused Android emulators",
    text: "Not started for over a month. Can't be restored",
    gone: "the Android emulators, with their apps and sign-ins.",
  },
  {
    id: "copies",
    safe: false,
    name: "Finished project copies",
    text: "Their pull requests are merged. Can't be restored",
    gone: "the project copies, with their .env files. Their work is already merged.",
    byHand: true,
  },
  {
    id: "idle",
    safe: false,
    name: "Copies you don't use",
    text: "Nothing happened in them for over 3 weeks. Can't be restored",
    gone: "the project copies, with everything that is only in them.",
    single: true,
    byHand: true,
  },
  {
    id: "recent",
    safe: false,
    name: "Simulators you use",
    text: "Opened in the last month. Can't be restored",
    gone: SIMULATORS_GONE,
    single: true,
    byHand: true,
  },
  {
    id: "worktrees",
    safe: false,
    name: "Leftover worktrees",
    text: "Not projects in lpm, and unchanged for over a week. Can't be restored",
    gone: "the worktrees, with files Git ignores in them, like .env. Their branches and commits stay.",
  },
  {
    id: "folders",
    safe: false,
    name: "Folders you added",
    text: "Emptied, but the folder stays. Can't be restored",
    gone: "everything in the folders you added.",
  },
];

export const GROUPS: readonly DiskGroup[] = LISTED.map((g) => ({
  word: g.name[0].toLowerCase() + g.name.slice(1),
  ...g,
}));

export const DISK_GROUP_NAMES = Object.fromEntries(GROUPS.map((g) => [g.id, g.name])) as Record<DiskGroupId, string>;

/** Whether what goes is back by itself once it's needed, or never needed, and is yours
 *  to begin with. */
export const comesBack = (id: DiskGroupId) => GROUPS.some((g) => g.id === id && !g.gone && !g.stops && !g.byHand);

/** Whether it's a simulator, which can be emptied instead of deleted. */
export const isSimulator = (id: DiskGroupId) => id === "simulators" || id === "recent";

/** Whether it's a copy of a project, which leaves lpm with its folder. */
export const isProjectCopy = (id: DiskGroupId) => id === "copies" || id === "idle";

/** Whether a tick still stands once its item was cleaned or used: what turns up
 *  under that name later is more of the same. */
export const keepsTick = (id: DiskGroupId) => comesBack(id) || id === "folders";
