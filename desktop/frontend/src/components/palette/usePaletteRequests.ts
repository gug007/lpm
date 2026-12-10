import { useEffect, type RefObject } from "react";
import { usePalette } from "../../store/palette";
import type { TerminalViewHandle } from "../TerminalView";

// A project's side of the palette: once it is the project on screen, it puts
// the service or conversation the palette picked in front of its terminals.
export function usePaletteRequests(
  projectName: string,
  onScreen: boolean,
  terminalRef: RefObject<TerminalViewHandle | null>,
  switchDetailView: (view: "terminal") => void,
): void {
  const pending = usePalette((s) => (s.request?.project === projectName ? s.request.nonce : null));
  useEffect(() => {
    if (pending === null || !onScreen) return;
    const request = usePalette.getState().takeRequest(projectName);
    if (!request) return;
    switchDetailView("terminal");
    if (request.kind === "service") terminalRef.current?.showService(request.service);
    else terminalRef.current?.openChatAt(request.session, request.query);
  }, [pending, onScreen, projectName, terminalRef, switchDetailView]);
}
