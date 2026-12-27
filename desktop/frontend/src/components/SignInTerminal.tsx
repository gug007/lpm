import { useEffect, useRef, useState } from "react";
import { StartTerminalWithCwdEnv, StopTerminal } from "../../bridge/commands";
import { useCmdInject } from "../hooks/terminals/useCmdInject";
import { useTerminalFontSize } from "../hooks/useTerminalFontSize";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { InteractivePane } from "./InteractivePane";

interface SignInTerminalProps {
  // A site's own sign-in, such as `gh auth login`.
  command: string;
  // Where the shell starts; marked with its computer for a paired one.
  cwd: string;
  shown: boolean;
  onDone: () => void;
}

// A command line sign-in, in a small terminal of its own inside a dialog. It
// closes by itself once the sign-in goes through.
export function SignInTerminal({ command, cwd, shown, onDone }: SignInTerminalProps) {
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
        scheduleCmdInject(id, `${command} && exit`);
      },
      () => done.current(),
    );
    return () => {
      gone = true;
      cancelPendingInjects();
      if (started) void StopTerminal(started).catch(() => {});
    };
  }, [command, cwd, scheduleCmdInject, cancelPendingInjects]);

  return (
    <div className="relative flex h-[200px] flex-col overflow-hidden rounded-lg bg-[var(--terminal-bg)]">
      {terminalId && (
        <InteractivePane terminalId={terminalId} visible={shown} fontSize={fontSize} cwd={cwd} onExit={() => done.current()} />
      )}
    </div>
  );
}
