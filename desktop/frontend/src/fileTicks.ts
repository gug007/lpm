// Files ticked off in a review of the working copy, a turn or a branch. A tick
// says "read from this version to that one", so two reads that meet make one:
// a file read up to yesterday, then its last turn, is read as a whole.

/** What a changed file was and is, by its contents (file_marks.rs). */
export interface FileMark {
  from: string;
  to: string;
}

export type Read = readonly [from: string, to: string];

export type TickState = "viewed" | "changed" | null;

/** "changed": read from the same start, up to a version since replaced. */
export function tickState(reads: readonly Read[], { from, to }: FileMark): TickState {
  const reached = new Set([from]);
  for (let before = 0; before !== reached.size; ) {
    before = reached.size;
    for (const [a, b] of reads) if (reached.has(a)) reached.add(b);
  }
  if (reached.size === 1) return null;
  return reached.has(to) ? "viewed" : "changed";
}

/** Ticks the file off, or takes back whatever had it read up to now. */
export function toggled(reads: readonly Read[], mark: FileMark): readonly Read[] {
  return tickState(reads, mark) === "viewed"
    ? reads.filter(([, to]) => to !== mark.to)
    : [...reads, [mark.from, mark.to]];
}
