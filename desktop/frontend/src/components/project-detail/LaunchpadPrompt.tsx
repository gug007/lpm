import { useRef, useState } from "react";
import type { Launchpad, LaunchpadProject } from "../../hooks/useLaunchpad";
import { InputComposer } from "../InputComposer";
import { LaunchpadClaudeAccount } from "./LaunchpadClaudeAccount";
import { LaunchpadCodexAccount } from "./LaunchpadCodexAccount";
import { LaunchpadComposer } from "./LaunchpadComposer";
import { LaunchpadDestinationTabs } from "./LaunchpadDestinationTabs";
import { LaunchpadMissingAgent } from "./LaunchpadMissingAgent";
import { LaunchpadModelMenu } from "./LaunchpadModelMenu";
import { LaunchpadPlainStart } from "./LaunchpadPlainStart";
import { LaunchpadFoldersMenu } from "./LaunchpadFoldersMenu";
import { LaunchpadShellMenu } from "./LaunchpadShellMenu";
import { takesFolders } from "../../agentFolders";
import { takesPrompt, type LaunchpadOption } from "../../launchpadAgentActions";

// The launchpad's prompt: where it goes picked at the top of the box, then a
// command for a terminal or, for an agent, the terminal input itself
// (LaunchpadComposer), or nothing where its agent can't take one. ↵ starts it in
// a new tab; left empty, the pick just opens.
export function LaunchpadPrompt({
  project,
  launchpad,
  focusRequest,
  fontSize = 13,
  onSelect,
  onStarted,
}: {
  project: LaunchpadProject;
  launchpad: Launchpad;
  // Bumped when ⌘T asked for the launcher, so the prompt takes the keyboard.
  focusRequest: number;
  // The field's text size, in px.
  fontSize?: number;
  onSelect: (id: string) => void;
  onStarted?: () => void;
}) {
  const { tabs, option, command, pick, missing } = launchpad;
  const boxRef = useRef<HTMLDivElement>(null);
  // Picking between the terminal, an agent and one that takes no prompt swaps
  // the field, so one that had the keyboard hands it to the next.
  const [handoff, setHandoff] = useState(0);
  const field = (o: LaunchpadOption | null) => (!o ? "command" : takesPrompt(o) ? "prompt" : "none");
  const select = (id: string) => {
    const next = tabs.flatMap((t) => t.options).find((o) => o.id === id) ?? null;
    if (field(next) !== field(option) && boxRef.current?.contains(document.activeElement)) {
      setHandoff((n) => n + 1);
    }
    onSelect(id);
  };
  const started = (ok: boolean) => {
    if (ok) onStarted?.();
    return ok;
  };
  const startTerminal = () => void started(launchpad.start());
  const header = <LaunchpadDestinationTabs tabs={tabs} value={option?.id ?? "terminal"} onChange={select} />;
  const controls = option && (
    <>
      {option.agent === "claude" && (
        <LaunchpadClaudeAccount projectName={project.name} picked={launchpad.account} onPick={launchpad.pickAccount} />
      )}
      {option.agent === "codex" && (
        <LaunchpadCodexAccount projectName={project.name} picked={launchpad.account} onPick={launchpad.pickAccount} />
      )}
      {takesFolders(option.agent) && <LaunchpadFoldersMenu projectName={project.name} />}
      {pick && <LaunchpadModelMenu pick={pick} onChange={launchpad.changePick} projectName={project.name} />}
    </>
  );

  const blocked = missing && (
    <LaunchpadMissingAgent
      missing={missing}
      onInstall={() => {
        launchpad.install();
        onStarted?.();
      }}
    />
  );

  return (
    <div ref={boxRef}>
      {option && !takesPrompt(option) ? (
        <LaunchpadPlainStart
          label={option.label}
          header={header}
          controls={controls}
          blocked={blocked}
          focusRequest={focusRequest + handoff}
          fontSize={fontSize}
          onStart={() => void started(launchpad.startAgent("", {}))}
        />
      ) : option ? (
        <LaunchpadComposer
          project={project}
          option={option}
          header={header}
          controls={controls}
          blocked={blocked}
          focusRequest={focusRequest + handoff}
          fontSize={fontSize}
          onStart={(text, images) => started(launchpad.startAgent(text, images))}
        />
      ) : (
        <InputComposer
          key={launchpad.seedKey}
          defaultValue={launchpad.value}
          tone="terminal"
          fontSize={fontSize}
          onChange={launchpad.setValue}
          onSubmit={startTerminal}
          focusRequest={focusRequest + handoff}
          placeholder="Command to run (optional)"
          header={header}
          history={{ terminalId: project.name, projectName: project.name, terminalLabel: project.label }}
          aiCwd={project.root}
          footer={
            <>
              <span className="min-w-0 flex-1" />
              <LaunchpadShellMenu projectName={project.name} picked={launchpad.shell} onPick={launchpad.setShell} />
              <button
                type="button"
                onClick={startTerminal}
                disabled={launchpad.value.pending}
                className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--text-primary)] px-3 text-[12px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:opacity-50"
              >
                {command ? "Run" : "Open Terminal"}
                <kbd className="font-sans text-[11px] opacity-85">↵</kbd>
              </button>
            </>
          }
        />
      )}
    </div>
  );
}
