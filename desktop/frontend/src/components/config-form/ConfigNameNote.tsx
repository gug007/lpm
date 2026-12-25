import type { NameProblem } from "../../visualConfigYaml";
import { ConfigNote } from "./ConfigNote";

/** Under a row whose name keeps it out of the file. */
export function ConfigNameNote({ problem, name }: { problem: NameProblem | null; name: string }) {
  if (!problem) return null;
  return (
    <ConfigNote>
      {problem === "missing" ? "Not saved until it has a name." : `Not saved: “${name}” is already used above.`}
    </ConfigNote>
  );
}
