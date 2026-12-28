import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Cpu } from "lucide-react";
import { providerMeta } from "../agentStatus";
import { useAnchoredPanel } from "../hooks/useAnchoredPanel";
import { useInstalledAgents } from "../hooks/useInstalledAgents";
import { aiEffectiveEffort, aiEfforts, aiModels } from "../types";
import { pickSummary, type ModelPick, type SwitchableCLI } from "../agentModelSwitch";
import { raceAgents } from "../copyAgents";
import { peerSlugOf } from "../peer/markers";
import { AgentGlyph } from "./terminal/AgentGlyph";
import { SegmentedControl } from "./ui/SegmentedControl";

interface RunModelSelectProps {
  // The agent this run starts, and run #1's.
  cli: SwitchableCLI;
  first: SwitchableCLI;
  onAgent: (cli: SwitchableCLI) => void;
  // It starts what run #1 does, so no pick means the same model.
  same: boolean;
  value: ModelPick;
  onChange: (pick: ModelPick) => void;
  // The project it's made from, whose computer has the agents.
  project: string;
}

const PANEL_WIDTH = 300;

// The agent, model and reasoning level one run starts with.
export function RunModelSelect({ cli, first, onAgent, same, value, onChange, project }: RunModelSelectProps) {
  const [open, setOpen] = useState(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: () => setOpen(false),
    width: PANEL_WIDTH,
    flip: true,
  });

  const agents = raceAgents(first, cli, useInstalledAgents(project));
  const models = aiModels(cli, peerSlugOf(project) ?? undefined);
  const levels = aiEfforts(cli, value.model);
  const pinned = !same || Boolean(value.model || value.effort);
  const unpicked = same ? "Same" : "Default";
  const unpickedModel = cli === first ? `${unpicked} model` : providerMeta(cli).short;
  const start = value.model ? "" : unpickedModel;
  const summary = [start, pickSummary(cli, value)].filter(Boolean).join(" · ");

  const pickModel = (model: string) =>
    onChange({ model, effort: aiEffectiveEffort(cli, model, value.effort) });

  const column = (
    title: string,
    rows: { value: string; label: string }[],
    current: string,
    pick: (v: string) => void,
  ) => (
    <div className="min-w-0 flex-1">
      <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-[var(--text-muted)]">{title}</div>
      {rows.map((row) => {
        const active = row.value === current;
        return (
          <button
            key={row.value || "same"}
            type="button"
            onClick={() => pick(row.value)}
            className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors ${
              active
                ? "bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            <span className="min-w-0 flex-1 truncate">{row.value ? row.label : unpicked}</span>
            {active && <Check size={14} className="shrink-0" />}
          </button>
        );
      })}
    </div>
  );

  const panel =
    open &&
    style &&
    createPortal(
      <div
        ref={panelRef}
        style={style}
        className="z-[70] flex flex-col rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      >
        {agents.length > 1 && (
          <div className="shrink-0 p-1 pb-0">
            <SegmentedControl
              ariaLabel="Agent"
              fullWidth
              value={cli}
              options={agents.map((agent) => ({
                value: agent,
                label: (
                  <span className="flex items-center justify-center gap-1.5">
                    <AgentGlyph agent={agent} size={12} />
                    {providerMeta(agent).short}
                  </span>
                ),
              }))}
              onChange={(agent) => agent !== cli && onAgent(agent)}
            />
          </div>
        )}
        <div className="flex max-h-80 min-h-0 gap-1 overflow-y-auto p-1">
          {column("Model", models, value.model, pickModel)}
          {levels.length > 0 &&
            column("Level", levels, value.effort, (effort) => onChange({ ...value, effort }))}
        </div>
      </div>,
      document.body,
    );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Model and level this run starts with"
        className={`flex h-9 w-[10.5rem] shrink-0 items-center gap-1.5 rounded-lg border bg-[var(--bg-secondary)] pl-2.5 pr-2 text-[12px] font-medium transition-colors ${
          open
            ? "border-[var(--accent-cyan)]/50 text-[var(--text-primary)]"
            : pinned
              ? "border-[var(--border)] text-[var(--accent-cyan)]"
              : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        <Cpu size={13} className="shrink-0 opacity-70" />
        <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {panel}
    </>
  );
}
