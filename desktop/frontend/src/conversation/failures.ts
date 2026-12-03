import type { ToolItem } from "./types";

const sameStep = (a: ToolItem, b: ToolItem) => a.what === b.what && a.subject === b.subject && a.path === b.path;

/** A turn's failed calls: those still failed, and how many a later run of the
 *  same step put right, so a fixed failure doesn't read as an open one. */
export function failures(calls: ToolItem[]): { failed: ToolItem[]; fixed: number } {
  const failed: ToolItem[] = [];
  let fixed = 0;
  calls.forEach((call, i) => {
    if (call.state !== "failed") return;
    if (calls.slice(i + 1).some((later) => later.state === "done" && sameStep(later, call))) fixed++;
    else failed.push(call);
  });
  return { failed, fixed };
}

/** "1 failed", and "1 failed, then passed" for those put right. */
export function failedLabel(work: { failed: ToolItem[]; fixed: number }): { open?: string; fixed?: string } {
  return {
    open: work.failed.length > 0 ? `${work.failed.length} failed` : undefined,
    fixed: work.fixed > 0 ? `${work.fixed} failed, then passed` : undefined,
  };
}
