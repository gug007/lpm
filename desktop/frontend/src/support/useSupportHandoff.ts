import { useCallback, useEffect, useRef, useState } from "react";
import { SupportFix, SupportGithubStatus } from "../../bridge/commands";

/** A fix the chat made that can't become a pull request from this computer yet. */
export interface StuckFix {
  github: "noCli" | "signedOut";
  title: string;
  patch: string;
}

// Watches for a fix that has nowhere to go: the chat changed lpm's source but
// GitHub's CLI isn't here or isn't signed in. Looked at whenever the agent
// stops working and when the window comes back, never on a timer, and GitHub
// is asked only once there's a fix.
export function useSupportHandoff(cwd: string, working: boolean, shown: boolean) {
  const [fix, setFix] = useState<StuckFix | null>(null);
  const run = useRef(0);

  const check = useCallback(async () => {
    const mine = ++run.current;
    const found: { title: string; patch: string } | null = await SupportFix(cwd).catch(() => null);
    const github: string = found?.patch ? await SupportGithubStatus().catch(() => "ready") : "ready";
    if (mine !== run.current) return;
    setFix(found && (github === "noCli" || github === "signedOut") ? { github, ...found } : null);
  }, [cwd]);

  useEffect(() => {
    if (shown && !working) void check();
  }, [shown, working, check]);

  // Installing the CLI or signing in happens in another app.
  const stuck = !!fix;
  useEffect(() => {
    if (!stuck || !shown) return;
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [stuck, shown, check]);

  return { fix, check };
}
