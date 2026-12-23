import { EMPTY_USAGE, emptyRecap, emptyStats } from "./empty";
import { SAMPLE } from "./sample";
import type { Seed } from "./types";

export const PREVIEW_PROJECT = "myapp";

export interface SeedChoice {
  seed: Seed;
  omit: string[];
  selected?: string;
  // The project that opens with its services running and its agents mid-task.
  working?: string;
  // One project, shaped by the config a docs page sends it.
  preview?: boolean;
}

// `?seed=sample` opens the sample workspace (`&omit=a,b` leaves projects out for
// a tour to add, `&working=a` opens that one with its services running and its
// agents mid-task); `?config=preview` a fresh install holding one project for a
// config editor to shape; anything else is a fresh install, which leaves out
// every project so the folder picker hands them out.
export function seedFor(params: URLSearchParams): SeedChoice {
  if (params.get("seed") === "sample") {
    const omit = (params.get("omit") ?? "").split(",").filter(Boolean);
    const working = params.get("working") || undefined;
    const selected = working ?? SAMPLE.projects.find((p) => !omit.includes(p.name))?.name;
    return { seed: SAMPLE, omit, selected, working };
  }
  const fresh: SeedChoice = {
    seed: { ...SAMPLE, usage: EMPTY_USAGE, stats: emptyStats, recap: emptyRecap },
    omit: SAMPLE.projects.map((p) => p.name),
  };
  if (params.get("config") === "preview") return { ...fresh, selected: PREVIEW_PROJECT, preview: true };
  return fresh;
}
