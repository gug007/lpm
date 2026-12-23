// Pull requests built on one another, as pull_stacks.rs places them.
import type { ProjectPull } from "./pulls";

export interface PullStack {
  /** 1 for the one to merge first. */
  place: number;
  /** How many there are from that one to the last built on this. */
  of: number;
  /** The pull request it's built on; absent for the first. */
  on?: number;
  /** The branch it merges into. */
  base: string;
}

export interface NestedPull {
  pull: ProjectPull;
  /** How many of the ones listed with it it's built on. */
  depth: number;
}

/** "2 of 2 · on #38", or "1 of 2 · merges into main" for the first. */
export function stackLabel({ place, of, on, base }: PullStack): string {
  return `${place} of ${of} · ${on ? `on #${on}` : `merges into ${base}`}`;
}

function byPath(a: number[], b: number[]): number {
  for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/** `pulls` in their order, but each one built on another right after it. Built
 *  on one that is only in `all`, it follows the next one down that is listed. */
export function nestPulls(pulls: readonly ProjectPull[], all: readonly ProjectPull[]): NestedPull[] {
  const on = new Map(all.map((p) => [p.number, p.stack?.on]));
  const listed = new Set(pulls.map((p) => p.number));
  const paths = pulls.map((pull) => {
    const path = new Set<number>();
    for (let at: number | undefined = pull.number; at !== undefined && !path.has(at); at = on.get(at)) path.add(at);
    return [...path].filter((n) => listed.has(n)).reverse();
  });
  // A stack stands where the first of its pull requests did.
  const first = new Map<number, number>();
  paths.forEach((path, i) => path.forEach((n) => first.has(n) || first.set(n, i)));
  return pulls
    .map((pull, i) => ({ pull, depth: paths[i].length - 1, key: paths[i].map((n) => first.get(n) ?? i) }))
    .sort((a, b) => byPath(a.key, b.key))
    .map(({ pull, depth }) => ({ pull, depth }));
}
