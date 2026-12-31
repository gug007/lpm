import { useEffect, useState, type ReactNode } from "react";
import type { AgentTab } from "../../agentMentions";
import { providerMeta } from "../../agentStatus";
import { launchpadHistoryKey, launchpadInputId } from "../../composerLaunch";
import type { LaunchpadProject } from "../../hooks/useLaunchpad";
import type { LaunchpadOption } from "../../launchpadAgentActions";
import { focusComposer } from "../../store/composerDrafts";
import { TerminalComposer } from "../TerminalComposer";
import { noop } from "./constants";

const NO_TERMINALS: AgentTab[] = [];

// The launchpad's prompt once an agent is picked: the terminal input itself
// (slash commands, "@" mentions, attachments, prompt tabs and its tools), with
// what's typed as the agent's first prompt and Send starting it.
export function LaunchpadComposer({
  project,
  option,
  header,
  controls,
  blocked,
  focusRequest,
  fontSize,
  onStart,
}: {
  project: LaunchpadProject;
  option: LaunchpadOption;
  header: ReactNode;
  controls: ReactNode;
  // Why its agent can't start here.
  blocked?: ReactNode;
  focusRequest: number;
  // The field's text size, in px.
  fontSize: number;
  onStart: (text: string, images: Record<string, string>) => boolean;
}) {
  const id = launchpadInputId(project.name);
  // Its slash commands, "@" mentions, memory sessions and prompt history load
  // once it first has the keyboard, so a + popup only hovered loads none, and
  // stay loaded as a focused pane's do.
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (focusRequest > 0) focusComposer(id);
  }, [focusRequest, id]);

  return (
    <div onFocus={() => setFocused(true)}>
      <TerminalComposer
        terminalId={id}
        historyKey={launchpadHistoryKey(project.name)}
        projectName={project.name}
        shown
        focused={focused}
        targetLabel={option.label}
        agent={providerMeta(option.agent).short}
        agentStarted={false}
        terminals={NO_TERMINALS}
        cwd={project.root}
        launchCmd={option.action?.cmd ?? option.agent}
        fontSize={fontSize}
        canFork={false}
        onFork={noop}
        canForkCopy={false}
        onForkCopy={noop}
        onSubmit={() => false}
        onFocusTerminal={noop}
        onDetachMemory={noop}
        launch={{
          header,
          placeholder: `Task for ${option.label} (optional)`,
          label: `Start ${option.label}`,
          controls,
          blocked,
          start: onStart,
        }}
      />
    </div>
  );
}
