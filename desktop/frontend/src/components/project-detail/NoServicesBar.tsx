import { useEffect, useState } from "react";
import { SearchX, Sparkles } from "lucide-react";
import { GenerateProjectConfig, ReadConfig, SaveConfig } from "../../../bridge/commands";
import { checkAICLIs } from "../../hooks/useAIPicker";
import { toast } from "../../notifications/toast";
import { deleteService } from "../../serviceConfig";
import { AI_CLI_OPTIONS, type AICLI } from "../../types";
import { projectLayer, queueWrite } from "../../yamlQueue";
import { AIGenerateModal } from "../AIGenerateModal";
import { BarButton } from "../BarButton";

const AGENT_NAMES: Record<AICLI, string> = {
  claude: "Claude",
  codex: "Codex",
  gemini: "Gemini",
  opencode: "OpenCode",
};

interface NoServicesBarProps {
  projectName: string;
  // The placeholder service adding the folder wrote.
  placeholder: string;
  onAddService: () => void;
  // A drafted config to finish in the config editor, unsaved.
  onEditDraft: (yaml: string) => void;
  onChanged: (newName?: string) => void;
}

// A project whose files named nothing to run got a placeholder service: says
// so, and offers to draft the config with an agent, add a service, or keep the
// project for terminals only.
export function NoServicesBar({ projectName, placeholder, onAddService, onEditDraft, onChanged }: NoServicesBarProps) {
  const [agent, setAgent] = useState<AICLI | null | undefined>(undefined);
  const [drafting, setDrafting] = useState<{ current: string } | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    let current = true;
    checkAICLIs(projectName)
      .then((a) => current && setAgent(AI_CLI_OPTIONS.find((o) => a[o.value])?.value ?? null))
      .catch(() => current && setAgent(null));
    return () => {
      current = false;
    };
  }, [projectName]);

  if (agent === undefined) return null;

  const draft = async () => {
    const current = await ReadConfig(projectName).catch(() => "");
    setDrafting({ current: typeof current === "string" ? current : "" });
  };

  const apply = async (yaml: string, save: boolean) => {
    setDrafting(null);
    if (!save) {
      onEditDraft(yaml);
      return;
    }
    try {
      const newName = await queueWrite(projectLayer(projectName).queueKey, () => SaveConfig(projectName, yaml));
      toast.success("Config saved");
      onChanged(typeof newName === "string" && newName ? newName : undefined);
    } catch (err) {
      toast.error("Couldn't save the config", { description: String(err) });
    }
  };

  const justTerminals = async () => {
    setRemoving(true);
    try {
      await deleteService(projectName, placeholder);
      onChanged();
    } catch (err) {
      toast.error("Couldn't remove the placeholder service", { description: String(err) });
      setRemoving(false);
    }
  };

  return (
    <div className="mt-1 flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]/40 px-3 py-1.5 text-[12px]">
      <SearchX size={13} className="shrink-0 text-[var(--text-muted)]" />
      <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
        <span className="font-medium text-[var(--text-primary)]">No services found.</span> lpm looks for them in
        package.json, Procfile, compose and other project files.
      </span>
      <BarButton
        disabled={removing}
        title="Remove the placeholder service and use this project for terminals and agents"
        onClick={() => void justTerminals()}
      >
        Just terminals
      </BarButton>
      <BarButton strong={!agent} onClick={onAddService}>
        Add a service
      </BarButton>
      {agent && (
        <BarButton strong icon={<Sparkles size={12} strokeWidth={1.9} />} onClick={() => void draft()}>
          Draft with {AGENT_NAMES[agent]}
        </BarButton>
      )}
      {drafting && (
        <AIGenerateModal
          open
          scope={projectName}
          current={drafting.current}
          startWith={agent ?? undefined}
          onCancel={() => setDrafting(null)}
          onGenerate={(cli, extraPrompt, genId) => GenerateProjectConfig(projectName, cli, extraPrompt, genId)}
          onApply={(yaml, save) => void apply(yaml, save)}
        />
      )}
    </div>
  );
}
