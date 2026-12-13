import { SetCopyPorts } from "../../bridge/commands";
import { COPY_PORT_STEP, fixedHint, portedServices } from "../copyPorts";
import { toast } from "../notifications/toast";
import { stripMarker } from "../peer/markers";
import { useAppStore, type PortConflictPrompt } from "../store/app";
import type { ProjectInfo } from "../types";
import { displayNameForProjectName, findParentProject, projectDisplayName } from "./ProjectNameDisplay";

const originalOf = (p: ProjectInfo) => stripMarker(p.parentName || p.name);

// In the port conflict dialog, when a copy can't start because other copies of
// the same project (or the original) hold its ports: give every copy its own
// ports instead of stopping them.
export function PortConflictOwnPorts({ prompt }: { prompt: PortConflictPrompt }) {
  const projects = useAppStore((s) => s.projects);
  const busy = useAppStore((s) => s.resolvingPortConflict);
  const project = projects.find((p) => p.name === prompt.projectName);
  const recheck = prompt.recheck;
  if (!project?.parentName || project.copyPorts || !recheck) return null;
  const holders = prompt.conflicts.map((c) => projects.find((p) => stripMarker(p.name) === c.lpmProject));
  if (holders.some((h) => !h || originalOf(h) !== originalOf(project))) return null;

  const parent = findParentProject(project, projects) ?? project;
  const original = projectDisplayName(parent);
  const name = displayNameForProjectName(project.name, projects);
  const conflicting = new Set(prompt.conflicts.map((c) => c.service));
  const fixed = portedServices(parent).filter((s) => s.fixed && conflicting.has(s.name));

  const go = async () => {
    const { refreshProjects, settlePortConflict } = useAppStore.getState();
    useAppStore.setState({ resolvingPortConflict: true });
    try {
      await SetCopyPorts(project.name, COPY_PORT_STEP);
      await refreshProjects();
      settlePortConflict(await recheck());
    } catch (err) {
      useAppStore.setState({ resolvingPortConflict: false });
      toast.error(`Couldn't give ${original}'s copies their own ports: ${String(err)}`);
    }
  };

  return (
    <div className="mt-3 rounded-lg bg-[var(--bg-secondary)] px-3.5 py-3">
      <p className="text-sm font-medium text-[var(--text-primary)]">Run both at once</p>
      <p className="mt-0.5 text-xs leading-snug text-[var(--text-muted)]">
        {fixed.length > 0 ? (
          fixed.map((s) => fixedHint(s.port, s.name)).join(" ")
        ) : (
          <>
            Give each copy of {original} its own ports: {name} starts {COPY_PORT_STEP} or more ports up, and the
            others keep running.
          </>
        )}
      </p>
      {fixed.length === 0 && (
        <button
          onClick={go}
          disabled={busy}
          className="mt-2.5 rounded-lg bg-[var(--text-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          Use own ports &amp; start
        </button>
      )}
    </div>
  );
}
