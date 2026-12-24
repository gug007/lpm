import { useEffect, useRef } from "react";
import type { GitModalTarget } from "../components/ProjectGitModals";
import { useGitRequest } from "../store/gitRequest";

// The sidebar's side of a Git dialog asked for from elsewhere, opened once the
// asking keypress is over (see useDuplicateRequests).
export function useGitRequests(open: (target: GitModalTarget) => void): void {
  const latest = useRef(open);
  latest.current = open;
  const pending = useGitRequest((s) => s.request?.seq ?? null);
  useEffect(() => {
    if (pending === null) return;
    const target = useGitRequest.getState().take();
    if (!target) return;
    window.setTimeout(() => latest.current(target), 0);
  }, [pending]);
}
