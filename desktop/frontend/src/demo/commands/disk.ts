import { AUTO_CLEANUP_CHANGED, AUTO_CLEANUP_DONE, type AutoCleanupStatus } from "../../autoCleanup";
import { bytesOf, KEPT, type DiskCleaned, type DiskItem, type DiskLook, type DiskPlace } from "../../diskItems";
import { comesBack } from "../../diskGroups";
import { formatDisk } from "../../formatDisk";
import type { DiskOutlook } from "../../diskOutlook";
import { applyPick, NO_PICKS, type DiskPicks, type PickChange } from "../../diskPicks";
import type { Gone } from "../../diskHistory";
import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { cleanups, daysAgo, GB, LARGEST, noteCleanup, sizesBefore, waitFor, waitingPlaces } from "./diskMemory";
import { diskOthersCommands } from "./diskOthers";
import { diskSimulatorAppCommands } from "./diskSimulatorApps";
import { demoOwn } from "./diskSpace";
import { diskWorktreeCommands, isOpened } from "./diskWorktrees";
import { autoCleanup } from "./settings";
import { packagesCleaned } from "./startInstalls";
import { project, projects, type Project } from "./state";
import { wait } from "../wait";

const XCODE_APP = "cache/xcode/Shop-bqvzmdkfjhwnyclxgtreapsoiumb";

const WORKTREE = { group: "worktrees", name: "saas-app", project: "saas-app", tick: false } as const;

// Everything outside the projects, by the place it's found in.
type SharedItem = Omit<DiskItem, "project"> & { project?: string };
const SHARED: Record<string, { name: string; items: SharedItem[]; inUse?: string }> = {
  "run/3f9a1c07be52": {
    name: "saas-app",
    items: [{ id: "run/3f9a1c07be52", group: "runs", name: "saas-app", bytes: 5.2 * GB, usedAt: daysAgo(5), tick: true }],
  },
  "cache/gradle": {
    name: "Gradle",
    items: [{ id: "cache/gradle", group: "caches", name: "Gradle", bytes: 1.5 * GB, usedAt: daysAgo(0), emptiedAt: null, tick: true }],
  },
  "cache/npm": {
    name: "npm",
    items: [{ id: "cache/npm", group: "caches", name: "npm", bytes: 0.8 * GB, usedAt: daysAgo(0), emptiedAt: daysAgo(9), tick: true }],
  },
  "cache/npx": {
    name: "npx",
    items: [
      {
        id: "cache/npx",
        group: "caches",
        name: "npx",
        bytes: 0.6 * GB,
        usedAt: null,
        emptiedAt: null,
        tick: true,
        note: "Commands not run with npx for a month",
        parts: [
          { path: "create-next-app", bytes: 0.4 * GB },
          { path: "prettier", bytes: 0.2 * GB },
        ],
      },
    ],
  },
  "cache/go-modules": {
    name: "Go",
    items: [{ id: "cache/go-modules", group: "caches", name: "Go", folder: "modules", bytes: 1.2 * GB, usedAt: daysAgo(3), emptiedAt: null, tick: true }],
  },
  "cache/pnpm": {
    name: "pnpm",
    items: [{ id: "cache/pnpm", group: "caches", name: "pnpm", bytes: 0.7 * GB, usedAt: null, emptiedAt: null, tick: true, note: "Only what no project links to" }],
  },
  versions: {
    name: "Agent versions",
    items: [
      {
        id: "version/cursor/2026.10.14",
        group: "versions",
        name: "Cursor agent 2026.10.14",
        bytes: 0.7 * GB,
        usedAt: daysAgo(38),
        tick: false,
        note: "Replaced by 2026.11.19",
      },
    ],
  },
  android: {
    name: "Android parts",
    items: [
      { id: "android/ndk;25.0.1234567", group: "android", name: "NDK r25 (25.0.1234567)", bytes: 2.4 * GB, usedAt: null, tick: false, note: "No project in lpm names it" },
    ],
  },
  [XCODE_APP]: {
    name: "Xcode · Shop",
    items: [
      {
        id: XCODE_APP,
        group: "build",
        name: "Xcode",
        folder: "Shop",
        bytes: 3.4 * GB,
        usedAt: daysAgo(16),
        tick: true,
        parts: [{ path: XCODE_APP.slice("cache/xcode/".length), bytes: 3.4 * GB }],
      },
    ],
  },
  "cache/xcode/shared": { name: "Xcode", items: [], inUse: "It's open. Close it to clean this" },
  simulators: {
    name: "Simulators",
    items: [
      { id: "simulator/1", group: "simulators", name: "iPhone 17 Pro (iOS 27.0)", bytes: 8.1 * GB, usedAt: daysAgo(54), tick: false },
      { id: "simulator/2", group: "simulators", name: "iPad mini (iOS 26.4)", bytes: 5.4 * GB, usedAt: daysAgo(70), tick: false },
      { id: "simulator/3", group: "recent", name: "iPhone 17 (iOS 27.2)", bytes: 11.6 * GB, usedAt: daysAgo(0), tick: false, busy: "Open now" },
      { id: "simulator/4", group: "recent", name: "iPhone 17e (iOS 27.2)", bytes: 6.3 * GB, usedAt: daysAgo(4), tick: false },
    ],
  },
  previews: {
    name: "Simulator pictures",
    items: [
      { id: "previews/1", group: "previews", name: "iPhone 17 Pro (iOS 27.0)", bytes: 2.6 * GB, usedAt: daysAgo(54), tick: true, within: "simulator/1" },
      { id: "previews/4", group: "previews", name: "iPhone 17e (iOS 27.2)", bytes: 1.9 * GB, usedAt: daysAgo(4), tick: true, within: "simulator/4" },
    ],
  },
  leftovers: {
    name: "Simulator recordings and logs",
    items: [
      { id: "leftovers/4/recordings", group: "leftovers", name: "iPhone 17e (iOS 27.2)", folder: "test recordings", bytes: 1.3 * GB, usedAt: daysAgo(4), tick: false, within: "simulator/4" },
      { id: "leftovers/1/logs", group: "leftovers", name: "iPhone 17 Pro (iOS 27.0)", folder: "system logs", bytes: 0.5 * GB, usedAt: daysAgo(54), tick: false, within: "simulator/1" },
    ],
  },
  runtimes: {
    name: "iOS versions",
    items: [
      { id: "runtime/1", group: "runtimes", name: "iOS 26.4", bytes: 8.2 * GB, usedAt: daysAgo(70), tick: false, note: "iPad mini stops working" },
    ],
  },
  emulators: {
    name: "Android emulators",
    items: [{ id: "emulator/Pixel_11", group: "emulators", name: "Pixel 11", bytes: 7.4 * GB, usedAt: daysAgo(41), tick: false }],
  },
  docker: {
    name: "Docker",
    items: [
      {
        id: "docker",
        group: "docker",
        name: "Docker build cache",
        bytes: 9.7 * GB,
        usedAt: daysAgo(0),
        tick: false,
        aged: [
          { days: 1, bytes: 8.3 * GB },
          { days: 3, bytes: 7.6 * GB },
          { days: 7, bytes: 5.9 * GB },
          { days: 30, bytes: 1.4 * GB },
        ],
      },
    ],
  },
  strays: {
    name: "Builds outside your projects",
    items: [
      { id: "stray/1", group: "strays", name: "~/.cache/agent-tests/target", bytes: 3.4 * GB, usedAt: daysAgo(11), tick: false },
      { id: "stray/2", group: "strays", name: "/private/tmp/try-fix/target", bytes: 1.2 * GB, usedAt: daysAgo(3), tick: false },
    ],
  },
  "worktrees/saas-app": {
    name: "Worktrees of saas-app",
    items: [
      { ...WORKTREE, id: "worktree/saas-app/fix-login", folder: "fix-login", bytes: 1.6 * GB, usedAt: daysAgo(23), note: "Has a .env of its own" },
      { ...WORKTREE, id: "worktree/saas-app/try-queue", folder: "try-queue", bytes: 0.9 * GB, usedAt: daysAgo(40), busy: "12 files not committed" },
    ],
  },
};

// The ones someone added here, by the place they're listed as.
const added = new Map<string, string>();

function folderItem(place: string, name: string): DiskItem {
  return {
    id: place,
    group: "folders",
    name,
    project: null,
    bytes: 4.3 * GB,
    usedAt: daysAgo(12),
    tick: false,
    parts: [
      { path: "target", bytes: 3.9 * GB },
      { path: "out", bytes: 0.4 * GB },
    ],
  };
}

const cleaned = new Map<string, number>();
const kept = new Set<string>();
const UNPICKED: DiskPicks = { ...NO_PICKS, ages: {} };
let picks = UNPICKED;
export const cleanedBytes = () => [...cleaned.values(), ...partly.values()].reduce((n, bytes) => n + bytes, 0);

// Each build folder by its share of the project, and how many days longer than
// the project it went unused. What was used in the last day isn't ticked.
const BUILDS = { "core/target": [2.2, 9], "apps/web/.next": [0.6, 0], "apps/mobile/build": [0.3, 30] } as const;
const PACKAGES = { node_modules: 0.5, "apps/web/node_modules": 0.14 };

function projectItems(p: Project): DiskItem[] {
  const own = demoOwn(p.name);
  const days = own % 21;
  const part = (path: string, share: number) => ({ path, bytes: Math.round(own * share) });
  const about = { name: p.label ?? p.name, project: p.name };
  const builds = Object.entries(BUILDS).map(([path, [share, more]]): DiskItem => {
    const parts = [part(path, share)];
    const unused = days + more;
    return {
      ...about,
      id: `build/${p.name}/${path}`,
      group: "build",
      folder: path,
      bytes: parts[0]!.bytes,
      usedAt: daysAgo(unused),
      tick: unused > 0,
      parts,
    };
  });
  const parts = Object.entries(PACKAGES).map(([path, share]) => part(path, share));
  const bytes = parts.reduce((n, one) => n + one.bytes, 0);
  return [...builds, { ...about, id: `packages/${p.name}`, group: "packages", bytes, usedAt: daysAgo(days), tick: false, parts }];
}

// What stays while the project's services run: only old builds nothing works in go.
const isHeld = (item: DiskItem) => !item.tick || item.folder === "apps/web/.next";

function look(place: string): DiskLook {
  if (kept.has(place)) return { items: [], leftAlone: KEPT };
  const inUse = SHARED[place]?.inUse;
  if (inUse) return { items: [], leftAlone: { why: inUse, inUse: true } };
  const name = place.startsWith("project/") ? place.slice("project/".length) : null;
  const p = name === null ? undefined : project(name);
  const folder = added.get(place);
  if (folder) return { items: [folderItem(place, folder)].filter((item) => !cleaned.has(item.id)), leftAlone: null };
  const items = p ? projectItems(p) : (SHARED[place]?.items ?? []).map((item) => whatsLeft({ ...item, project: item.project ?? null }));
  const left = items.filter((item) => !cleaned.has(item.id) && !isOpened(item));
  if (!p?.running.size) return { items: left, leftAlone: null };
  return { items: left.filter((item) => !isHeld(item)), leftAlone: { why: "Its services are running", inUse: true, services: [p.name] } };
}

function places(): DiskPlace[] {
  const here = [...projects.values()].filter((p) => !p.remote);
  return [
    ...here.map((p) => ({ id: `project/${p.name}`, name: p.label ?? p.name })),
    ...Object.entries(SHARED).map(([id, { name }]) => ({ id, name })),
    ...[...added].map(([id, name]) => ({ id, name })),
  ].map((place) => ({ ...place, kept: kept.has(place.id) }));
}

const EVERY_DAYS = { day: 1, week: 7, month: 30 };

function auto(): AutoCleanupStatus {
  const { on, every } = autoCleanup();
  return { next: on ? daysAgo(-EVERY_DAYS[every]) : null, last: null };
}

export const diskCommands: CommandMap = {
  disk_auto: auto,
  disk_auto_now: () => {
    void cleanNow();
    return true;
  },
  disk_low: () => null,
  disk_places: places,
  disk_look: ({ place }) => look(String(place)),
  disk_in_use_size: ({ place }) => {
    const p = project(String(place).slice("project/".length));
    return p ? bytesOf(projectItems(p).filter(isHeld)) : 0;
  },
  disk_keep: ({ place, keep }) => {
    if (keep) kept.add(String(place));
    else kept.delete(String(place));
    return null;
  },
  disk_picks: () => picks,
  disk_pick: ({ group, items, on }) => {
    picks = applyPick(picks, { group, items, on } as PickChange, Date.now());
    return null;
  },
  disk_pick_age: ({ item, days }) => {
    picks = { ...picks, ages: { ...picks.ages, [String(item)]: Number(days) } };
    return null;
  },
  disk_reset_picks: () => {
    picks = UNPICKED;
    return null;
  },
  disk_add_folder: ({ path }): DiskPlace => {
    const place = { id: `folder/${added.size + 1}`, name: String(path) };
    added.set(place.id, place.name);
    return place;
  },
  disk_forget_folder: ({ place }) => {
    added.delete(String(place));
    return null;
  },
  disk_waiting: waitingPlaces,
  disk_wait: ({ place, on }) => {
    waitFor(String(place), on === true);
    emitEvent(AUTO_CLEANUP_CHANGED);
    return null;
  },
  disk_note: ({ at, cleaned }) => {
    noteCleanup(Number(at), cleaned as Gone[]);
    return null;
  },
  disk_history: cleanups,
  disk_checked: ({ sizes }) => sizesBefore(sizes as Record<string, number>),
  disk_largest: async () => {
    await wait(900);
    return LARGEST;
  },
  ...diskOthersCommands,
  ...diskWorktreeCommands,
  ...diskSimulatorAppCommands,
  disk_clean: ({ item }) => clean(String(item)),
  disk_clean_unused: ({ item, days }) => cleanPart(String(item), Number(days)),
  // An emptied one takes too little to be listed.
  disk_reset: ({ item }) => clean(String(item)),
  disk_outlook: (): DiskOutlook => ({ fullInDays: 27, less: { bytes: 38 * GB, since: daysAgo(6) } }),
};

async function cleanNow() {
  const all = places().flatMap((place) => look(place.id).items);
  const going = all.filter((item) => comesBack(item.group) && item.tick);
  for (const item of going) await clean(item.id);
  emitEvent(AUTO_CLEANUP_DONE, { title: `Freed ${formatDisk(bytesOf(going))}`, body: "lpm cleaned up what you hadn't used lately.", asked: true });
}

// How much of one went that is still there.
const partly = new Map<string, number>();

async function cleanPart(id: string, days: number): Promise<DiskCleaned> {
  const freed = SHARED[id]?.items[0]?.aged?.find((part) => part.days === days)?.bytes ?? 0;
  await wait(350);
  const more = Math.max(0, freed - (partly.get(id) ?? 0));
  partly.set(id, Math.max(freed, partly.get(id) ?? 0));
  return { freed: more, problem: null };
}

/** `item` without the old part that went. */
function whatsLeft(item: DiskItem): DiskItem {
  const less = (bytes: number) => Math.max(0, bytes - (partly.get(item.id) ?? 0));
  return { ...item, bytes: less(item.bytes), aged: item.aged?.map((part) => ({ ...part, bytes: less(part.bytes) })) };
}

async function clean(id: string): Promise<DiskCleaned> {
  const all = places().map((place) => look(place.id));
  const found = all.flatMap((l) => l.items).find((i) => i.id === id);
  if (!found) return { freed: 0, problem: "It was opened or changed since, so it stays." };
  await wait(350);
  cleaned.set(id, found.bytes);
  if (found.group === "packages" && found.project) packagesCleaned(found.project, found.bytes);
  return { freed: found.bytes, problem: null };
}
