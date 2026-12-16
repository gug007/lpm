import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { scriptsSummary } from "../copyScripts";
import { BarButton } from "./BarButton";
import { CollapsibleSection } from "./CollapsibleSection";
import { CopyScriptField } from "./CopyScriptField";
import { HELPER_TEXT } from "./ui/fields";
import type { CopyScriptsForm } from "./useCopyScripts";

interface CopyScriptsSectionProps {
  form: CopyScriptsForm;
  // Changes each time the dialog opens, which starts closed every time.
  session: number;
  originalName: string;
  item: string;
}

// The Duplicate and New worktree dialogs' Advanced section: the scripts every
// copy of the project runs. The choice is the original's and saves as soon as
// a field is left, like the other options copies share.
export function CopyScriptsSection({ form, session, originalName, item }: CopyScriptsSectionProps) {
  const { scripts, draft, edit, save, allow } = form;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [session]);
  if (!scripts) return null;
  const held = scripts.setup.held || scripts.cleanup.held;

  return (
    <CollapsibleSection
      title="Advanced"
      open={open}
      onToggle={() => setOpen((v) => !v)}
      summary={held ? <span className="text-[var(--accent-amber)]">{scriptsSummary(scripts)}</span> : scriptsSummary(scripts)}
    >
      <div className="space-y-4 px-4 py-3" onBlur={() => void save()}>
        {held && (
          <div className="flex items-center gap-2.5 text-[12px] leading-snug text-[var(--text-secondary)]">
            <ShieldAlert size={14} className="shrink-0 text-[var(--accent-amber)]" />
            <span className="min-w-0 flex-1">
              The scripts in this repo's <span className="font-mono">.lpm.yml</span> don't run until you allow them.
            </span>
            <BarButton strong onClick={allow}>
              Allow
            </BarButton>
          </div>
        )}
        <CopyScriptField
          title="Setup script"
          hint={`Runs in the ${item} once it's made, before anything starts in it.`}
          placeholder="e.g. npm run db:create"
          script={scripts.setup}
          value={draft.setup}
          onChange={(setup) => edit({ setup })}
        />
        <CopyScriptField
          title="Cleanup script"
          hint={`Runs in the ${item} just before it's deleted.`}
          placeholder="e.g. npm run db:drop"
          script={scripts.cleanup}
          value={draft.cleanup}
          onChange={(cleanup) => edit({ cleanup })}
        />
        <p className={HELPER_TEXT}>
          Both run for every copy of {originalName}, however it's made or deleted.{" "}
          <span className="font-mono">$LPM_PROJECT_NAME</span> is the copy's name and{" "}
          <span className="font-mono">$LPM_ORIGINAL_ROOT</span> is {originalName}'s folder.
        </p>
      </div>
    </CollapsibleSection>
  );
}
