import type { NameProblem } from "../../visualConfigYaml";

/** Under a row whose name keeps it out of the file. */
export function ConfigNameNote({ problem, name }: { problem: NameProblem | null; name: string }) {
  if (!problem) return null;
  return (
    <span role="status" className="text-[11px] text-[var(--accent-amber-text)]">
      {problem === "missing" ? "Not saved until it has a name." : `Not saved: “${name}” is already used above.`}
    </span>
  );
}
