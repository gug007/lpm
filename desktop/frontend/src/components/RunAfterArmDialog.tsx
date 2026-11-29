import { toast } from "../notifications/toast";
import { armRunAfter, useRunAfter } from "../store/runAfter";
import { ClockIcon } from "./icons";
import { ActionInputsModal } from "./project-detail/ActionInputsModal";

// An action's questions, asked as it's set to wait so nothing waits on an
// answer later: "Runs once, after CI passes on main" over them.
export function RunAfterArmDialog() {
  const arming = useRunAfter((s) => s.arming);
  const setArming = useRunAfter((s) => s.setArming);
  if (!arming) return null;
  const { project, action, option, initial } = arming;
  return (
    <ActionInputsModal
      projectName={project}
      action={action}
      initial={initial}
      note={
        <div className="mt-2.5 flex items-center gap-2 rounded-md bg-[color-mix(in_srgb,var(--accent-amber)_12%,transparent)] px-2.5 py-1.5 text-[11.5px] text-[var(--text-primary)]">
          <span className="flex shrink-0 text-[var(--accent-amber)]">
            <ClockIcon size={13} />
          </span>
          <span className="min-w-0 flex-1">Runs once, after {option.label}</span>
          {option.now && <span className="shrink-0 text-[var(--text-muted)]">{option.now}</span>}
        </div>
      }
      submitLabel={`Run ${option.chip}`}
      onCancel={() => setArming(null)}
      onSubmit={(values) => {
        setArming(null);
        armRunAfter(project, action, option, values).catch((err: unknown) =>
          toast.error("Couldn't set it to wait", { description: String(err) }),
        );
      }}
    />
  );
}
