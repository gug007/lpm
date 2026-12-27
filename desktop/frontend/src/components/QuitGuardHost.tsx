import { useEffect } from "react";
import { QuitRequestHeard } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import {
  answerInstead,
  cancelQuit,
  checkWaitingToQuit,
  quitNow,
  quitStoppingEverything,
  quitWhenDone,
  requestQuit,
  useQuitGuard,
} from "../quitGuard";
import { onStatusEntriesChange } from "../projectStatusEntries";
import { onCommandsChange } from "../quitCommands";
import { QuitBusyAgentsDialog } from "./QuitBusyAgentsDialog";

/** The app menu's Quit, asked here first: agents mid-task and commands still
 *  running are listed and the user picks whether they keep running with lpm closed or stop — or, where
 *  they can't outlive lpm, whether to end them now or once they are done.
 *  Pressing Quit again while asked quits at once. */
export function QuitGuardHost() {
  const asking = useQuitGuard((s) => s.asking);
  const questions = useQuitGuard((s) => s.questions);
  const waiting = useQuitGuard((s) => s.waiting);
  const commands = useQuitGuard((s) => s.commands);
  const canKeep = useQuitGuard((s) => s.canKeep);

  useEffect(
    () =>
      EventsOn("menu-quit", (seq: number) => {
        void QuitRequestHeard(seq).catch(() => {});
        requestQuit();
      }),
    [],
  );

  useEffect(() => {
    if (!waiting) return;
    const check = () => void checkWaitingToQuit();
    check();
    const offs = [onStatusEntriesChange(check), onCommandsChange(check)];
    return () => offs.forEach((off) => off());
  }, [waiting]);

  return (
    <QuitBusyAgentsDialog
      places={asking}
      questions={questions}
      commands={commands}
      canKeep={canKeep}
      onCancel={cancelQuit}
      onAnswer={answerInstead}
      onQuitNow={quitNow}
      onQuitWhenDone={quitWhenDone}
      onStopEverything={quitStoppingEverything}
    />
  );
}
