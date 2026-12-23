export type CheckState = "none" | "some" | "all";

export function checkState(selectedCount: number, total: number): CheckState {
  if (selectedCount === 0) return "none";
  return selectedCount === total ? "all" : "some";
}
