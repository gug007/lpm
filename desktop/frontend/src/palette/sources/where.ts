import { MACHINE } from "../../machineWords";
import { peerSlugOf } from "../../peer/markers";

// The paired computers' names, by slug.
export type Machines = Readonly<Record<string, string>>;

// Where a row belongs, with the computer's name for a project that isn't on
// this one: the same project on two computers reads the same otherwise.
export function whereDetail(home: string | undefined, project: string, machines: Machines): string | undefined {
  const slug = peerSlugOf(project);
  if (!slug) return home;
  const on = `on ${machines[slug] ?? MACHINE.anotherMachine}`;
  return home ? `${home} ${on}` : on;
}
