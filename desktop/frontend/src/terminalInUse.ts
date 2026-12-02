import { create } from "zustand";
import { EventsEmit, EventsOn } from "../bridge/runtime";
import { useAppStore } from "./store/app";

// The tab someone is working in inside one of lpm's other windows — a detached
// project or the quick terminal — told to the main window, which only sees its
// own tabs and would otherwise toast about an agent the person is answering.

const EVENT = "terminal-in-use";

interface InUse {
  window: string;
  projectName: string;
  terminalId: string | null;
}

export const useTerminalsInUse = create<{ byWindow: Record<string, InUse> }>(() => ({ byWindow: {} }));

/** Whether another window has this tab on screen with the person in it. A
 *  detached window closed without saying so stops counting once its project is
 *  back in the main window. */
export function inUseElsewhere(projectName: string, terminalId: string): boolean {
  const { detached } = useAppStore.getState();
  return Object.values(useTerminalsInUse.getState().byWindow).some(
    (t) =>
      t.projectName === projectName &&
      t.terminalId === terminalId &&
      (!t.window.startsWith("detached:") || detached.has(projectName)),
  );
}

/** The main window's side: keeps what the other windows report. */
export function listenTerminalsInUse(): () => void {
  return EventsOn(EVENT, (report: InUse) =>
    useTerminalsInUse.setState((s) => ({ byWindow: { ...s.byWindow, [report.window]: report } })),
  );
}

/** Another window's side: the tab it has the person in, or null. */
export function reportTerminalInUse(window: string, projectName: string, terminalId: string | null): void {
  EventsEmit(EVENT, { window, projectName, terminalId } satisfies InUse);
}
