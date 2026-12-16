import { useMemo } from "react";
import { usePeerAlias } from "../../hooks/usePeerAlias";
import { peerSlugOf } from "../../peer/markers";
import { machineCommands, THIS_MACHINE, type MachineScope } from "./machineCommands";
import { MACHINE } from "../../machineWords";

// The machine a project lives on: this one, or the connected one whose marker
// its name carries, where its AI generations read their global instructions.
export function useProjectMachine(projectName: string): MachineScope {
  const slug = peerSlugOf(projectName);
  const alias = usePeerAlias(slug);

  return useMemo(
    () => (slug ? { slug, name: alias ?? MACHINE.anotherMachine, commands: machineCommands(slug) } : THIS_MACHINE),
    [slug, alias],
  );
}
