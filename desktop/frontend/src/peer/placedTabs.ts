// Tabs opened here somewhere other than the end of a connected computer's strip.
// That computer adds each at the end of its own and this one follows its order,
// so the first listing that holds one is answered with the order here instead.
const placed = new Set<string>();

export const notePlacedTab = (id: string): void => void placed.add(id);

/** Whether the host now lists a tab placed here, which then counts as told. */
export function takePlacedTabs(listed: readonly string[]): boolean {
  const known = listed.filter((id) => placed.has(id));
  known.forEach((id) => placed.delete(id));
  return known.length > 0;
}
