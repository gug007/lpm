import { useAppStore } from "../store/app";
import { fixLoopRunning, useCiFixLoops } from "../store/ciFixLoop";
import type { CiFixLoop } from "../types";

/** The fix loop running in the checkout at `projectPath`, if one is. */
export function useFixLoopAt(projectPath: string): CiFixLoop | undefined {
  const name = useAppStore((s) => s.projects.find((p) => p.root === projectPath)?.name);
  const loop = useCiFixLoops((s) => (name ? s.loops[name] : undefined));
  return fixLoopRunning(loop) ? loop : undefined;
}
