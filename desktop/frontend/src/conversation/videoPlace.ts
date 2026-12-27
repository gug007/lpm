import { readLocalJson, writeLocalJson } from "../localJson";

// Where each video in a chat was left, by its path, so it goes on from there
// after another one played, its row was scrolled away or lpm was closed.
const KEY = "lpm:video-places:v1";
const KEEP = 100;
// This close to its start or end, in seconds, a video isn't partway.
const EDGE = 3;
// A playing video says where it is about four times a second, which is more
// often than storage needs to hear.
const SAVE_EVERY = 5;

let places: Map<string, number> | null = null;
let saved: { path: string; at: number } | null = null;

function parse(value: unknown): Map<string, number> | undefined {
  if (!Array.isArray(value)) return undefined;
  return new Map(
    value.filter((e): e is [string, number] => Array.isArray(e) && typeof e[0] === "string" && Number.isFinite(e[1])),
  );
}

const load = () => (places ??= readLocalJson(KEY, parse, new Map<string, number>()));

/** The second `path` was left at; 0 when it isn't partway. */
export const videoPlace = (path: string): number => load().get(path) ?? 0;

/** Keeps where `path` has got to of its `length`. `settled` when it won't say more for now. */
export function keepVideoPlace(path: string, at: number, length: number, settled = false): void {
  const all = load();
  const was = all.delete(path);
  const partway = at >= EDGE && length - at >= EDGE;
  if (partway) all.set(path, at);
  if (partway && !settled && saved?.path === path && Math.abs(at - saved.at) < SAVE_EVERY) return;
  if (!partway && !was) return;
  saved = { path, at };
  writeLocalJson(KEY, [...all].slice(-KEEP));
}

/** Reads storage again: a test's fresh start. */
export function forgetVideoPlaces(): void {
  places = null;
  saved = null;
}
