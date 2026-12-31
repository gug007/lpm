import type { AutoCleanup } from "./autoCleanup";
import { autoKinds } from "./autoCleanupItems";
import { keepsTick, type DiskGroup, type DiskGroupId } from "./diskGroups";
import type { PastCleaning } from "./diskHistory";
import type { DiskGroupRow, DiskItem } from "./diskItems";
import type { DiskPicks } from "./diskPicks";
import { readLocalJson, writeLocalJson } from "./localJson";

// A tick under You decide is also a yes to automatic cleanup, which someone who ticked
// it for this once may not mean. What they said yes to, by computer.
const KEY = "lpm:disk:always:v1";

const load = () =>
  readLocalJson(KEY, (kept) => (kept && typeof kept === "object" ? (kept as Record<string, DiskGroupId[]>) : undefined), {});

function save(machine: string, change: (agreed: DiskGroupId[]) => DiskGroupId[]): void {
  const all = load();
  writeLocalJson(KEY, { ...all, [machine]: change(all[machine] ?? []) });
}

export const agreeAlways = (machine: string, kinds: readonly DiskGroupId[]) =>
  save(machine, (agreed) => [...new Set([...agreed, ...kinds])]);

export const forgetAlways = (machine: string, kind: DiskGroupId) => {
  if (load()[machine]?.includes(kind)) save(machine, (agreed) => agreed.filter((id) => id !== kind));
};

/** What of `chosen` an automatic cleanup would go on taking, and nobody agreed to: not
 *  by saying so before, nor by letting lpm clean it already. */
export function newlyAutomatic(
  machine: string,
  { items, picks, settings, past }: { items: readonly DiskItem[]; picks: DiskPicks; settings: AutoCleanup | null; past: readonly PastCleaning[] },
  chosen: readonly DiskGroupRow[],
): DiskGroup[] {
  if (!settings?.on) return [];
  const { goes, forGood } = autoKinds(items, picks);
  const known = new Set<string>([
    ...(load()[machine] ?? []),
    ...past.filter((one) => one.by === "lpm").flatMap((one) => one.cleaned.map((gone) => gone.group)),
  ]);
  return [...goes, ...(settings.forGood ? forGood : [])].filter(
    ({ id, safe }) => !safe && keepsTick(id) && !known.has(id) && chosen.some((g) => g.id === id && g.state !== "none"),
  );
}
