import type { Before } from "../../diskGrowth";
import type { Gone, PastCleaning } from "../../diskHistory";

const DAY_S = 86_400;
export const GB = 1e9;

export const daysAgo = (days: number) => Math.floor(Date.now() / 1000) - days * DAY_S;

let history: PastCleaning[] = [
  {
    at: daysAgo(2),
    by: "lpm",
    cleaned: [
      { group: "build", name: "saas-app", freed: 6.4 * GB },
      { group: "caches", name: "npm", freed: 1.1 * GB },
    ],
  },
  {
    at: daysAgo(9),
    by: "you",
    cleaned: [
      { group: "simulators", name: "iPhone 16 (iOS 26.1)", freed: 4.8 * GB },
      { group: "simulators", name: "iPad Air (iOS 26.1)", freed: 3.9 * GB },
    ],
  },
];

export const cleanups = () => history;

export function noteCleanup(at: number, cleaned: Gone[]) {
  history = [{ at, by: "you", cleaned }, ...history.filter((past) => past.at !== at)];
}

// What each took three days ago, where that was less.
const GREW: Record<string, number> = { "build/saas-app/core/target": 3.2 * GB, docker: 2.5 * GB };

export function sizesBefore(sizes: Record<string, number>): Record<string, Before> {
  const at = daysAgo(3);
  return Object.fromEntries(
    Object.entries(sizes).map(([id, bytes]) => [id, { at, bytes: Math.max(0, bytes - (GREW[id] ?? 0)) }]),
  );
}

let waiting: string[] = [];
export const waitingPlaces = () => waiting;

export function waitFor(place: string, on: boolean) {
  waiting = [...waiting.filter((one) => one !== place), ...(on ? [place] : [])];
}

export const LARGEST = [
  { path: "/Users/you/Movies", name: "~/Movies", bytes: 39 * GB },
  { path: "/Users/you/Library/Application Support/Steam", name: "~/Library/Application Support/Steam", bytes: 26.3 * GB },
  { path: "/Applications", name: "/Applications", bytes: 18.2 * GB },
  { path: "/Users/you/datasets", name: "~/datasets", bytes: 9.7 * GB },
  { path: "/Library/Developer", name: "/Library/Developer", bytes: 6.1 * GB },
];
