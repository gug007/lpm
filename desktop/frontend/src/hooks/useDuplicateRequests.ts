import { useEffect, useRef } from "react";
import { useDuplicateRequest } from "../store/duplicateRequest";
import type { DuplicateDraft } from "../duplicateDraft";
import type { DuplicateMode } from "../types";

// The sidebar's side of a Duplicate or New worktree asked for from elsewhere.
// It opens once the asking keypress is over: a palette row runs on Return, and
// a dialog up during that same keypress would take it as its own confirm.
export function useDuplicateRequests(
  open: (name: string, mode: DuplicateMode, draft?: DuplicateDraft) => void,
): void {
  const latest = useRef(open);
  latest.current = open;
  const pending = useDuplicateRequest((s) => s.request?.seq ?? null);
  useEffect(() => {
    if (pending === null) return;
    const request = useDuplicateRequest.getState().take();
    if (!request) return;
    window.setTimeout(() => latest.current(request.name, request.mode, request.draft), 0);
  }, [pending]);
}
