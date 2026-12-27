import type { FileChanges } from "./commitParts";
import type { DiffRow } from "./components/diffRows";

/** The diff a commit of only the `ticked` changes makes. The lines of the
 *  others read as they do in the last commit, and a hunk with none ticked goes. */
export function tickedRows({ rows, changeOf }: FileChanges, ticked: ReadonlySet<number>): DiffRow[] {
  const out: DiffRow[] = [];
  let hunk: DiffRow[] = [];
  let keep = false;
  let oldNo = 0;
  // How many more lines the commit's version has than the last one's, so far.
  let shift = 0;
  const flush = () => {
    if (keep) out.push(...hunk);
    hunk = [];
    keep = false;
  };
  rows.forEach((row, i) => {
    if (row.kind === "hunk") {
      flush();
      hunk.push(row);
      return;
    }
    if (row.kind === "note") return;
    if (row.oldNo !== null) oldNo = row.oldNo;
    const at = changeOf[i];
    const goesIn = at !== null && ticked.has(at);
    if (row.type === "add") {
      if (!goesIn) return;
      shift++;
      hunk.push({ ...row, newNo: oldNo + shift });
    } else if (goesIn) {
      shift--;
      hunk.push(row);
    } else {
      hunk.push({ ...row, type: "ctx", newNo: oldNo + shift });
    }
    if (goesIn) keep = true;
  });
  flush();
  return out;
}
