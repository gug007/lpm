import { commitsText } from "./autoPull";
import type { Announced, AutoPulled } from "./autoPullRun";

/** The copies of one repository that an auto pull brought to the same commit. */
export interface AutoPullGroup {
  key: string;
  name: string;
  items: Announced[];
}

export const pullKey = (pulled: Pick<AutoPulled, "branch" | "to">) => `${pulled.branch}\n${pulled.to}`;

export function groupAnnounced(items: Announced[]): AutoPullGroup[] {
  const groups = new Map<string, Announced[]>();
  for (const item of items) {
    const key = pullKey(item.pulled);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups].map(([key, members]) => ({ key, name: groupName(members), items: members }));
}

const copies = (n: number) => (n === 1 ? "1 copy" : `${n} copies`);

// "web", "web and 3 copies", "4 copies of web", or "web and 2 more" for
// folders lpm doesn't know as copies of one project.
function groupName(items: Announced[]): string {
  const [first] = items;
  if (items.length === 1) return first.name;
  const bases = new Set(items.map((i) => i.copyOf ?? i.name));
  if (bases.size > 1) return `${first.name} and ${items.length - 1} more`;
  const [base] = bases;
  const copyCount = items.filter((i) => i.copyOf).length;
  return copyCount === items.length ? `${copies(copyCount)} of ${base}` : `${base} and ${copies(copyCount)}`;
}

// Copies can stand at different commits before the pull: then a range.
export function groupCommits({ items }: AutoPullGroup): { text: string; most: number } {
  const counts = items.map((i) => i.pulled.count);
  const least = Math.min(...counts);
  const most = Math.max(...counts);
  return { text: least === most ? commitsText(most) : `${least}–${most} commits`, most };
}

export function groupMove({ items }: AutoPullGroup): string {
  const { from, to } = items[0].pulled;
  return items.every((i) => i.pulled.from === from) ? `${from} → ${to}` : `now at ${to}`;
}
