import type { AutoCleanupStatus } from "../../autoCleanup";
import { KEPT, type DiskCleaned, type DiskItem, type DiskLook, type DiskPlace } from "../../diskItems";
import type { CommandMap } from "../backend";
import { demoOwn } from "./diskSpace";
import { autoCleanup } from "./settings";
import { project, projects, type Project } from "./state";

const GB = 1e9;
const DAY_S = 86_400;

const usedAt = (days: number) => Math.floor(Date.now() / 1000) - days * DAY_S;

// Everything outside the projects, by the place it's found in.
const SHARED: Record<string, { name: string; items: Omit<DiskItem, "project">[]; inUse?: string }> = {
  "run/3f9a1c07be52": {
    name: "saas-app",
    items: [{ id: "run/3f9a1c07be52", group: "runs", name: "saas-app", bytes: 5.2 * GB, usedAt: usedAt(5), tick: true }],
  },
  "cache/gradle": {
    name: "Gradle",
    items: [{ id: "cache/gradle", group: "caches", name: "Gradle", bytes: 1.5 * GB, usedAt: null, tick: true }],
  },
  "cache/npm": {
    name: "npm",
    items: [{ id: "cache/npm", group: "caches", name: "npm", bytes: 0.8 * GB, usedAt: null, tick: true }],
  },
  "cache/xcode": { name: "Xcode", items: [], inUse: "It's open. Close it to clean this" },
  simulators: {
    name: "Simulators",
    items: [
      { id: "simulator/1", group: "simulators", name: "iPhone 17 Pro (iOS 27.0)", bytes: 8.1 * GB, usedAt: usedAt(54), tick: false },
      { id: "simulator/2", group: "simulators", name: "iPad mini (iOS 26.4)", bytes: 5.4 * GB, usedAt: usedAt(70), tick: false },
      { id: "simulator/3", group: "recent", name: "iPhone 17 (iOS 27.2)", bytes: 11.6 * GB, usedAt: usedAt(0), tick: false, busy: "Open now" },
      { id: "simulator/4", group: "recent", name: "iPhone 17e (iOS 27.2)", bytes: 6.3 * GB, usedAt: usedAt(4), tick: false },
    ],
  },
  previews: {
    name: "Simulator pictures",
    items: [
      { id: "previews/1", group: "previews", name: "iPhone 17 Pro (iOS 27.0)", bytes: 2.6 * GB, usedAt: usedAt(54), tick: false, within: "simulator/1" },
      { id: "previews/4", group: "previews", name: "iPhone 17e (iOS 27.2)", bytes: 1.9 * GB, usedAt: usedAt(4), tick: false, within: "simulator/4" },
    ],
  },
  runtimes: {
    name: "iOS versions",
    items: [
      { id: "runtime/1", group: "runtimes", name: "iOS 26.4", bytes: 8.2 * GB, usedAt: usedAt(70), tick: false, note: "iPad mini stops working" },
    ],
  },
  emulators: {
    name: "Android emulators",
    items: [{ id: "emulator/Pixel_11", group: "emulators", name: "Pixel 11", bytes: 7.4 * GB, usedAt: usedAt(41), tick: false }],
  },
  docker: {
    name: "Docker",
    items: [{ id: "docker", group: "docker", name: "Docker build cache", bytes: 9.7 * GB, usedAt: null, tick: false }],
  },
};

const OTHERS = {
  projects: { name: "Your projects", bytes: 61 * GB },
  simulators: { name: "Simulators", bytes: 31.4 * GB },
  runtimes: { name: "iOS versions for simulators", bytes: 24.8 * GB },
  emulators: { name: "Android emulators", bytes: 12.1 * GB },
  machines: { name: "Virtual machines", bytes: 18.5 * GB },
  chats: { name: "Agents' chat history", bytes: 3.2 * GB },
};

const cleaned = new Map<string, number>();
const kept = new Set<string>();
export const cleanedBytes = () => [...cleaned.values()].reduce((n, bytes) => n + bytes, 0);

function projectItems(p: Project): DiskItem[] {
  const own = demoOwn(p.name);
  const days = 1 + (own % 21);
  const item = (kind: "build" | "packages", folders: Record<string, number>): DiskItem => {
    const parts = Object.entries(folders).map(([path, share]) => ({ path, bytes: Math.round(own * share) }));
    return {
      id: `${kind}/${p.name}`,
      group: kind,
      name: p.label ?? p.name,
      project: p.name,
      bytes: parts.reduce((n, part) => n + part.bytes, 0),
      usedAt: usedAt(days),
      tick: kind === "build" && days > 3,
      parts,
    };
  };
  return [
    item("build", { "core/target": 2.2, "apps/web/.next": 0.6, "apps/mobile/build": 0.3 }),
    item("packages", { node_modules: 0.5, "apps/web/node_modules": 0.14 }),
  ];
}

function look(place: string): DiskLook {
  if (kept.has(place)) return { items: [], leftAlone: KEPT };
  const inUse = SHARED[place]?.inUse;
  if (inUse) return { items: [], leftAlone: { why: inUse, inUse: true } };
  const name = place.startsWith("project/") ? place.slice("project/".length) : null;
  const p = name === null ? undefined : project(name);
  if (p?.running.size) return { items: [], leftAlone: { why: "Its services are running", inUse: true } };
  const items = p ? projectItems(p) : (SHARED[place]?.items ?? []).map((item) => ({ ...item, project: null }));
  return { items: items.filter((item) => !cleaned.has(item.id)), leftAlone: null };
}

function places(): DiskPlace[] {
  const here = [...projects.values()].filter((p) => !p.remote);
  return [
    ...here.map((p) => ({ id: `project/${p.name}`, name: p.label ?? p.name })),
    ...Object.entries(SHARED).map(([id, { name }]) => ({ id, name })),
  ].map((place) => ({ ...place, kept: kept.has(place.id) }));
}

const EVERY_DAYS = { day: 1, week: 7, month: 30 };

function auto(): AutoCleanupStatus {
  const { on, every } = autoCleanup();
  return { next: on ? usedAt(-EVERY_DAYS[every]) : null, last: null };
}

export const diskCommands: CommandMap = {
  disk_auto: auto,
  disk_places: places,
  disk_look: ({ place }) => look(String(place)),
  disk_in_use_size: ({ place }) => {
    const p = project(String(place).slice("project/".length));
    return p ? projectItems(p).reduce((n, item) => n + item.bytes, 0) : 0;
  },
  disk_keep: ({ place, keep }) => {
    if (keep) kept.add(String(place));
    else kept.delete(String(place));
    return null;
  },
  disk_others: (): DiskPlace[] => Object.entries(OTHERS).map(([id, { name }]) => ({ id, name })),
  disk_other_size: async ({ id }) => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return OTHERS[id as keyof typeof OTHERS]?.bytes ?? null;
  },
  disk_clean: async ({ item }): Promise<DiskCleaned> => {
    const id = String(item);
    const all = places().map((place) => look(place.id));
    const found = all.flatMap((l) => l.items).find((i) => i.id === id);
    if (!found) return { freed: 0, problem: "It was opened or changed since, so it stays." };
    await new Promise((resolve) => setTimeout(resolve, 350));
    cleaned.set(id, found.bytes);
    return { freed: found.bytes, problem: null };
  },
};
