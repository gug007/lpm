import { useNow } from "../../hooks/useNow";
import { isMuted } from "../../projectNotify";
import { rowProps } from "../../settings-registry";
import { useAppStore } from "../../store/app";
import { useSettingsStore } from "../../store/settings";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { SettingsSection } from "../SettingsSection";
import { ProjectNotifyRow } from "./ProjectNotifyRow";

// Every project made quieter or given its own sound on this computer, to
// review and change in one place. Each is set from its menu in the sidebar.
export function ProjectNotifySection() {
  const map = useSettingsStore((s) => s.projectNotify);
  const projects = useAppStore((s) => s.projects);
  const entries = Object.entries(map ?? {});
  const now = useNow(entries.some(([, p]) => isMuted(p, Date.now())), 30_000);
  const row = rowProps("notifications.projects");
  const rows = entries
    .map(([name, policy]) => {
      const project = projects.find((p) => p.name === name);
      return { name, policy, project, label: displayNameForProjectName(name, projects) };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <SettingsSection id={row.id} title={row.label} description={row.description}>
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-[12px] text-[var(--text-muted)]">
          None yet. Right-click a project in the sidebar and choose Notifications to quiet it, mute it for a while, or
          give it a sound of its own.
        </p>
      ) : (
        <div className="@container">
          {rows.map(({ name, policy, project, label }) => (
            <ProjectNotifyRow
              key={name}
              target={{ name, original: project?.parentName ?? null }}
              policy={policy}
              label={label}
              listed={project !== undefined}
              now={now}
            />
          ))}
        </div>
      )}
    </SettingsSection>
  );
}
