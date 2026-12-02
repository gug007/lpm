import { useEffect } from "react";
import { useAttended } from "../attention";
import { REALM } from "../mirror";
import { reportTerminalInUse } from "../terminalInUse";

/** Tells the main window this window's tab on screen while it has the keyboard. */
export function useReportTerminalInUse(projectName: string, terminalId: string | null): void {
  const inUse = useAttended() ? terminalId : null;
  useEffect(() => reportTerminalInUse(REALM.id, projectName, inUse), [projectName, inUse]);
  useEffect(() => () => reportTerminalInUse(REALM.id, projectName, null), [projectName]);
}
