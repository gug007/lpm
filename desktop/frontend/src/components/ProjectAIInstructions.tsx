import { useState, type ComponentType } from "react";
import { Sparkles } from "lucide-react";
import { ProjectCommitInstructionsEditor } from "./ProjectCommitInstructionsEditor";
import { ProjectPRInstructionsEditor } from "./ProjectPRInstructionsEditor";
import { ProjectBranchNameInstructionsEditor } from "./ProjectBranchNameInstructionsEditor";
import { ProjectSubpage, SUBPAGE_COLUMN } from "./project-detail/ProjectSubpage";
import { BTN_SECONDARY } from "./ui/buttons";
import { CARD_CLASS } from "./ui/fields";
import { StatusChip } from "./ui/StatusChip";
import { Tooltip } from "./ui/Tooltip";
import type { PageBack } from "./ui/PageHeader";
import { InstructionPreview } from "./InstructionPreview";
import { UseGlobalInstructionsRow } from "./UseGlobalInstructionsRow";
import { useProjectMachine } from "./settings/useProjectMachine";
import { useInstructionsInEffect } from "./useInstructionsInEffect";
import { SOURCE_LABEL, type InstructionsInEffect, type InstructionsTarget } from "../instructionSources";
import { isPeerName } from "../peer/markers";
import { useAppStore } from "../store/app";

interface Section {
  id: InstructionsTarget;
  label: string;
  description: string;
  Editor: ComponentType<{ projectName: string; onBack: () => void }>;
}

const SECTIONS: Section[] = [
  {
    id: "commit",
    label: "Commit instructions",
    description: "How AI writes this project's commit messages",
    Editor: ProjectCommitInstructionsEditor,
  },
  {
    id: "pr",
    label: "PR instructions",
    description: "How AI writes this project's pull request titles and descriptions",
    Editor: ProjectPRInstructionsEditor,
  },
  {
    id: "branch",
    label: "Branch name instructions",
    description: "How AI names this project's branches",
    Editor: ProjectBranchNameInstructionsEditor,
  },
];

const TARGETS = SECTIONS.map((s) => s.id);

function previewOf({ source, parts }: InstructionsInEffect): string {
  const shown = source === "project" ? parts.filter((p) => p.source === "project") : parts;
  return [...new Set(shown.map((p) => p.text))].join("\n");
}

export function ProjectAIInstructions({ projectName, back }: { projectName: string; back: PageBack }) {
  const [activeId, setActiveId] = useState<InstructionsTarget | null>(null);
  const active = SECTIONS.find((s) => s.id === activeId);
  const machine = useProjectMachine(projectName);
  const { inEffect, setUseGlobal } = useInstructionsInEffect(projectName, TARGETS, machine.commands, !active);
  const useGlobal = inEffect.commit?.useGlobal ?? null;
  // A paired machine's global instructions are edited in its own Settings.
  const local = !isPeerName(projectName);
  const openGlobalDefaults = () => useAppStore.getState().openSettingsTab("git");

  if (active) {
    const { Editor } = active;
    return (
      <div className={`${SUBPAGE_COLUMN} flex min-h-0 flex-1 flex-col overflow-hidden pt-6`}>
        <Editor projectName={projectName} onBack={() => setActiveId(null)} />
      </div>
    );
  }

  return (
    <ProjectSubpage
      back={back}
      title="AI Instructions"
      icon={Sparkles}
      description="How AI writes commits, pull requests and branch names in this project. A section you don't customize follows the global instructions, then the repo's own rules, then lpm's default."
      actions={
        local && (
          <button type="button" onClick={openGlobalDefaults} className={BTN_SECONDARY}>
            Edit global defaults
          </button>
        )
      }
    >
      {useGlobal !== null && (
        <div className={`mb-4 px-5 py-4 ${CARD_CLASS}`}>
          <UseGlobalInstructionsRow on={useGlobal} onChange={setUseGlobal} />
        </div>
      )}
      <div className={`divide-y divide-[var(--border)] ${CARD_CLASS}`}>
        {SECTIONS.map((s) => {
          const state = inEffect[s.id];
          const custom = state?.source === "project";
          return (
            <div key={s.id} className="flex items-start justify-between gap-6 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">{s.label}</p>
                  {state && (
                    <StatusChip tone={custom ? "success" : "neutral"}>
                      {custom ? "Custom" : SOURCE_LABEL[state.source]}
                    </StatusChip>
                  )}
                </div>
                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{s.description}</p>
                {state && <InstructionPreview text={previewOf(state)} />}
              </div>
              {state && !custom ? (
                <Tooltip content="Write instructions for this project only" side="left">
                  <button onClick={() => setActiveId(s.id)} className={`${BTN_SECONDARY} shrink-0`}>
                    Customize
                  </button>
                </Tooltip>
              ) : (
                <button onClick={() => setActiveId(s.id)} className={`${BTN_SECONDARY} shrink-0`}>
                  Edit
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ProjectSubpage>
  );
}
