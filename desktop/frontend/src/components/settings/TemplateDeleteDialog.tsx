import { useEffect, useState } from "react";
import { deleteLabel, losesText, usersOf } from "../../templateUse";
import { modalErrorBannerClass } from "../../forms/styles";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import type { TemplateCommands } from "./templateCommands";
import { useTemplateUse } from "./useTemplateUse";

const NAME = "font-medium text-[var(--text-primary)]";

// Asks before a template goes, naming the projects that lose its actions and are
// changed with it.
export function TemplateDeleteDialog({
  template,
  commands,
  onClose,
}: {
  template: string | null;
  commands: TemplateCommands;
  onClose: () => void;
}) {
  const { use, loading } = useTemplateUse(commands, template);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setProblem(null), [template]);

  const remove = async () => {
    if (!template) return;
    setDeleting(true);
    setProblem(null);
    try {
      await commands.remove(template);
      onClose();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  const users = use ? usersOf(use) : [];
  const name = <span className={NAME}>{template}</span>;
  const inRepos = users.filter((p) => p.uses === "repo");
  return (
    <ConfirmDialog
      open={template !== null}
      title="Delete template"
      variant="destructive"
      widthClassName={users.length > 0 ? "w-[380px]" : undefined}
      confirmLabel={deleting ? "Deleting…" : use ? deleteLabel(use) : "Delete"}
      disabled={deleting || loading}
      onCancel={onClose}
      onConfirm={() => void remove()}
      body={
        <div className="flex flex-col gap-3">
          <p>
            {loading ? (
              <>Looking for projects that use {name}…</>
            ) : !use ? (
              <>Delete {name}? Projects that use it lose the actions it adds.</>
            ) : use.global ? (
              <>{name} is used by every project, through the global config. They lose the actions it adds and keep everything else.</>
            ) : users.length === 0 ? (
              <>No project uses {name}.</>
            ) : users.length === 1 ? (
              <>{name} is used by 1 project. It loses the actions the template adds and keeps everything else.</>
            ) : (
              <>
                {name} is used by {users.length} projects. They lose the actions it adds and keep everything else.
              </>
            )}
          </p>
          {users.length > 0 && (
            <ul className="max-h-[240px] divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]">
              {users.map((project) => (
                <li key={project.name} className="flex items-baseline justify-between gap-3 px-3 py-2">
                  <span className={`min-w-0 truncate text-[13px] ${NAME}`}>{project.label}</span>
                  <span className="max-w-[65%] shrink-0 truncate text-xs text-[var(--text-muted)]" title={losesText(project)}>
                    {losesText(project)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {inRepos.length > 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              The .lpm.yml in {inRepos.map((p) => p.label).join(", ")} names it too, and stays as it is.
            </p>
          )}
          {problem && (
            <p role="alert" className={modalErrorBannerClass}>
              {problem}
            </p>
          )}
        </div>
      }
    />
  );
}
