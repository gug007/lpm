import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ReadProjectInstructions, ReadRepoRules, SetUseGlobalInstructions } from "../../bridge/commands";
import {
  INSTRUCTION_PARTS,
  asRepoRules,
  instructionsInEffect,
  type InstructionsInEffect,
  type InstructionsTarget,
} from "../instructionSources";
import { useInstructionsDialog } from "../store/instructionsDialog";
import type { MachineCommands } from "./settings/machineCommands";

type ByTarget = Partial<Record<InstructionsTarget, InstructionsInEffect>>;

const text = (value: unknown) => (typeof value === "string" ? value : "");

async function readInEffect(
  projectName: string,
  targets: readonly InstructionsTarget[],
  machine: MachineCommands,
): Promise<ByTarget> {
  const rules = ReadRepoRules(projectName).then(asRepoRules, () => null);
  const entries = await Promise.all(
    targets.map(async (target) => {
      const texts = await Promise.all(
        INSTRUCTION_PARTS[target].map(async (part) => {
          const [own, global] = await Promise.all([
            ReadProjectInstructions(projectName, part.key).then(text, () => ""),
            machine.readInstructions(part.machineKind).then(text, () => ""),
          ]);
          return { own, global };
        }),
      );
      return [target, instructionsInEffect(target, texts, await rules)] as const;
    }),
  );
  return Object.fromEntries(entries);
}

// Which instructions a generation for each of `targets` (a constant list) would
// use in this project, read again whenever an instructions editor closes.
export function useInstructionsInEffect(
  projectName: string,
  targets: readonly InstructionsTarget[],
  machine: MachineCommands,
  shown = true,
): { inEffect: ByTarget; setUseGlobal: (on: boolean) => void } {
  const closedCount = useInstructionsDialog((s) => s.closedCount);
  const [switched, setSwitched] = useState(0);
  const [inEffect, setInEffect] = useState<ByTarget>({});

  useEffect(() => {
    if (!projectName || !shown) return;
    let cancelled = false;
    void readInEffect(projectName, targets, machine).then((read) => {
      if (!cancelled) setInEffect(read);
    });
    return () => {
      cancelled = true;
    };
  }, [projectName, targets, machine, shown, closedCount, switched]);

  const setUseGlobal = useCallback(
    (on: boolean) => {
      SetUseGlobalInstructions(projectName, on)
        .catch((err: unknown) => toast.error(`Couldn't change the instructions: ${err}`))
        .finally(() => setSwitched((n) => n + 1));
    },
    [projectName],
  );

  return { inEffect, setUseGlobal };
}
