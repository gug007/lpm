/** The way from a project's empty search to its matches in the others. */
export function elsewhereLabel(count: number, more = false): string {
  return count === 1 && !more ? "Show 1 match in another project" : `Show ${count}${more ? "+" : ""} matches in other projects`;
}
