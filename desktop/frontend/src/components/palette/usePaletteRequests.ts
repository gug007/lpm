import { useEffect, type RefObject } from "react";
import { useAppStore } from "../../store/app";
import { usePalette } from "../../store/palette";
import type { TerminalViewHandle } from "../TerminalView";

// A project's side of the palette: once it is the project on screen, it puts
// the service, conversation, file or new terminal the palette picked in front of its
// terminals, or its past sessions over whatever it shows.
export function usePaletteRequests(
  projectName: string,
  onScreen: boolean,
  terminalRef: RefObject<TerminalViewHandle | null>,
  switchDetailView: (view: "terminal") => void,
  openSessions: () => void,
): void {
  const pending = usePalette((s) => (s.request?.project === projectName ? s.request.nonce : null));
  // A project in its own window shows its tabs there, but they are kept here.
  const inOwnWindow = useAppStore((s) => s.detached.has(projectName));
  const terminalAsked = usePalette((s) => s.request?.kind === "terminal");
  const takes = onScreen || (inOwnWindow && terminalAsked);
  useEffect(() => {
    if (pending === null || !takes) return;
    const request = usePalette.getState().takeRequest(projectName);
    if (!request) return;
    if (request.kind === "resume") {
      openSessions();
      return;
    }
    switchDetailView("terminal");
    if (request.kind === "service") terminalRef.current?.showService(request.service);
    else if (request.kind === "terminal") terminalRef.current?.createTerminal();
    else if (request.kind === "files") void terminalRef.current?.openFilesTab(request.ask);
    else terminalRef.current?.openChatAt(request.session, request.query);
  }, [pending, takes, projectName, terminalRef, switchDetailView, openSessions]);
}
