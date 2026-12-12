import { useAppStore } from "./store/app";
import { usePalette } from "./store/palette";

// Selects the project and opens the service's output.
export function showService(project: string, service: string): void {
  useAppStore.getState().selectProject(project);
  usePalette.getState().ask({ kind: "service", project, service });
}
