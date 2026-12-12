import type { DiffModels } from "./reviewSource";

export type WholeFileChange = "added" | "deleted" | null;

// A file that is new or gone has nothing on one side to compare against, so the
// stack shows it as a single full-width column.
export function wholeFileChange(models: DiffModels): WholeFileChange {
  const original = models.original.getValueLength();
  const modified = models.modified.getValueLength();
  if (original === 0 && modified > 0) return "added";
  if (modified === 0 && original > 0) return "deleted";
  return null;
}
