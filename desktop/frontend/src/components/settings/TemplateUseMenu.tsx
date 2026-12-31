import { ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "../../notifications/toast";
import { usedBy, type TemplateProject, type TemplateUse } from "../../templateUse";
import { BTN_SECONDARY } from "../ui/buttons";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { TemplateUseRow } from "./TemplateUseRow";

// How many projects use the template, and a list to tick the ones that should.
export function TemplateUseMenu({
  template,
  use,
  onSet,
}: {
  template: string;
  use: TemplateUse;
  onSet: (project: string, on: boolean) => Promise<void>;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = async (project: TemplateProject) => {
    if (busy) return;
    setBusy(project.name);
    try {
      await onSet(project.name, !project.uses);
    } catch (err) {
      toast.error(`Couldn't change ${project.label}: ${err instanceof Error ? err.message : err}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${BTN_SECONDARY} flex items-center gap-1.5 ${open ? "bg-[var(--bg-active)]" : ""}`}
      >
        {usedBy(use)}
        <ChevronDown size={13} strokeWidth={2} />
      </button>
      {open && buttonRef.current && (
        <ContextMenuShell anchor={buttonRef.current} align="end" onClose={() => setOpen(false)}>
          <div role="menu" aria-label={`Use ${template} in`} className="flex max-h-[min(420px,60vh)] w-[236px] flex-col px-1.5 py-0.5">
            <div className="shrink-0 truncate px-2.5 pb-1.5 pt-1 text-[11px] text-[var(--text-muted)]">
              {use.global ? "Every project has it from the global config" : `Use ${template} in`}
            </div>
            <div className="min-h-0 overflow-y-auto">
              {use.projects.map((project) => (
                <TemplateUseRow
                  key={project.name}
                  project={project}
                  busy={busy === project.name}
                  onToggle={() => void toggle(project)}
                />
              ))}
              {use.projects.length === 0 && (
                <div className="px-2.5 py-1.5 text-[12px] text-[var(--text-muted)]">No projects yet</div>
              )}
            </div>
          </div>
        </ContextMenuShell>
      )}
    </>
  );
}
