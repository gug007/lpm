"use client";

import type { ReactNode } from "react";
import type { Agent } from "./layout-share-hash";
import type { LineSeparator, PreviewLine } from "./line-segments";
import { PreviewClaudeSession } from "./preview-claude-session";
import { PreviewCodexSession } from "./preview-codex-session";
import { PreviewNote } from "./preview-note";
import { useScenario } from "./preview-scenario-store";
import { PreviewScenarioSwitch } from "./preview-scenario-switch";
import { SCENARIOS, scenarioById, type Scenario, type ScenarioId } from "./preview-scenarios";
import { PreviewStatusLine } from "./preview-status-line";
import { PreviewStrip } from "./preview-strip";
import { PreviewWindow } from "./preview-window";

const AGENTS: Record<
  Agent,
  {
    name: string;
    flash: string;
    title: string;
    Session: (props: { scenario: ScenarioId; statusLine: ReactNode }) => ReactNode;
  }
> = {
  claude: {
    name: "Claude Code",
    flash: "rgba(217, 119, 87, 0.45)",
    title: "~/Projects/lpm — claude",
    Session: PreviewClaudeSession,
  },
  codex: {
    name: "Codex",
    flash: "rgba(16, 163, 127, 0.45)",
    title: "~/Projects/lpm — codex",
    Session: PreviewCodexSession,
  },
};

export function PreviewPanel({
  agent,
  lineFor,
  separator,
  compact = false,
}: {
  agent: Agent;
  lineFor: (scenario: Scenario) => PreviewLine;
  separator: LineSeparator;
  compact?: boolean;
}) {
  const scenarioId = useScenario();
  const scenario = scenarioById(scenarioId);
  const { name, flash, title, Session } = AGENTS[agent];
  const line = lineFor(scenario);
  const statusLine = (
    <PreviewStatusLine
      line={line}
      ghosts={compact ? [] : SCENARIOS.map(lineFor)}
      separator={separator}
      flashColor={flash}
      label={compact ? undefined : `${name} status line preview`}
      singleLine={compact}
    />
  );

  if (compact) {
    return <PreviewStrip label={`${name} status line, compact preview`}>{statusLine}</PreviewStrip>;
  }

  return (
    <div className="space-y-3">
      <PreviewScenarioSwitch />
      <PreviewWindow title={title} agent={agent}>
        <Session scenario={scenarioId} statusLine={statusLine} />
      </PreviewWindow>
      <PreviewNote note={scenario.notes[agent]} hidden={line.hidden} />
    </div>
  );
}
