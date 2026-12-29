import { useCallback, useEffect, useState } from "react";
import { ForgeProblem, PeerInvoke } from "../../../../bridge/commands";
import { loadGitHost, type GitHost } from "../../../gitForge";
import { useEventListener } from "../../../hooks/useEventListener";
import { eventForge } from "../../../jobsEvents";
import type { JobDraft } from "../../../jobsFormat";
import type { CliProblem } from "../../../pulls";
import type { ProjectInfo } from "../../../types";
import type { JobComputer } from "./useJobComputer";

// GitHub, or the GitLab a project is on, when the computer an automation runs
// on can't ask it about what starts the automation.
export interface ForgeTrouble {
  host: GitHost;
  problem: CliProblem;
  recheck: () => void;
}

const GITHUB: GitHost = { kind: "github", host: "", cliFound: true };
const GITLAB: GitHost = { kind: "gitlab", host: "", cliFound: true };

const problemOn = (slug: string | null, { kind, host }: GitHost): Promise<CliProblem | null> =>
  slug ? PeerInvoke(slug, "forge_problem", { kind, host }) : ForgeProblem(kind, host);

// Null when the event needs neither, nothing is wrong, or that can't be told.
// Checked again when the window is back: signing in or installing the CLI
// happens in another app.
export function useEventForge(
  open: boolean,
  draft: JobDraft,
  { slug, reachable }: JobComputer,
  project: ProjectInfo | undefined,
): ForgeTrouble | null {
  const wanted = open && reachable && !project?.isRemote ? eventForge(draft) : null;
  const root = project?.root ?? "";
  const [found, setFound] = useState<{ host: GitHost; problem: CliProblem } | null>(null);
  const [round, setRound] = useState(0);
  const recheck = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => setFound(null), [wanted, slug, root]);

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const check = async () => {
      const own = root ? await loadGitHost(root) : null;
      const fixed = wanted === "gitlab" ? GITLAB : GITHUB;
      const host = own && (wanted === "repo" || own.kind === wanted) ? own : fixed;
      const problem = await problemOn(slug, host);
      if (live) setFound(problem ? { host, problem } : null);
    };
    check().catch(() => {});
    return () => {
      live = false;
    };
  }, [wanted, slug, root, round]);

  const trouble = wanted ? found : null;
  useEventListener("focus", recheck, window, trouble !== null);
  return trouble && { ...trouble, recheck };
}
