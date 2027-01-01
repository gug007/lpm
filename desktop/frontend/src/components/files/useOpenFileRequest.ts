import { useEffect } from "react";
import { useFilesFocus } from "../../store/filesFocus";

/** Opens the file the rest of the app asks this Files tab for. */
export function useOpenFileRequest(paneId: string, onOpen: (path: string, line: number, col: number) => void): void {
  const request = useFilesFocus((s) => s.requests[paneId]);
  useEffect(() => {
    if (request?.kind !== "open") return;
    useFilesFocus.getState().clear(paneId);
    onOpen(request.path, request.line, request.col);
  }, [request, paneId, onOpen]);
}
