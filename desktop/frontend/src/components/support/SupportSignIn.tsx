import { useEffect, useRef, useState } from "react";
import { StartTerminalWithCwdEnv, StopTerminal } from "../../../bridge/commands";
import { cliLoginCommand } from "../../gitForge";
import { useCmdInject } from "../../hooks/terminals/useCmdInject";
import { useTerminalFontSize } from "../../hooks/useTerminalFontSize";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import { InteractivePane } from "../InteractivePane";

const SIGN_IN = `${cliLoginCommand(null)} --hostname github.com --web && exit`;

// GitHub's own sign-in, in a small terminal of its own inside the support
// window. It closes by itself once the sign-in goes through.
export function SupportSignIn({ cwd, shown, onDone }: { cwd: string; shown: boolean; onDone: () => void }) {
  const [terminalId, setTerminalId] = useState<string | null>(null);
  const { fontSize } = useTerminalFontSize();
  const noPrompt = useRef(undefined);
  const { scheduleCmdInject, cancelPendingInjects } = useCmdInject({ submitPromptRef: noPrompt });
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let started: string | null = null;
    let gone = false;
    StartTerminalWithCwdEnv(GLOBAL_TERMINALS_KEY, cwd, {}, null, null, null, false).then(
      (id: string) => {
        if (gone) return void StopTerminal(id).catch(() => {});
        started = id;
        setTerminalId(id);
        scheduleCmdInject(id, SIGN_IN);
      },
      () => done.current(),
    );
    return () => {
      gone = true;
      cancelPendingInjects();
      if (started) void StopTerminal(started).catch(() => {});
    };
  }, [cwd, scheduleCmdInject, cancelPendingInjects]);

  return (
    <div className="relative flex h-[200px] flex-col overflow-hidden rounded-lg bg-[var(--terminal-bg)]">
      {terminalId && (
        <InteractivePane terminalId={terminalId} visible={shown} fontSize={fontSize} cwd={cwd} onExit={() => done.current()} />
      )}
    </div>
  );
}
