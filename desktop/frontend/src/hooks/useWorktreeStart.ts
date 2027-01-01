import { useCallback, useEffect, useMemo, useState } from "react";
import { GitCommitCount, GitDefaultBranch, GitStatus, ListBranches } from "../../bridge/commands";
import { main } from "../../bridge/models";
import { branchKey } from "../components/branchUtils";
import { ignoresStart, startChoices, startFrom, startNote } from "../worktreeStart";
import { usePeerState } from "../peer/usePeerState";

interface Repo {
  status: main.GitStatus;
  branches: main.Branch[];
  defaultBranch: string;
}

// The branch a New worktree dialog's worktrees start from. `targets` are the
// projects they're made of, which can be on other computers.
export function useWorktreeStart(root: string | undefined, enabled: boolean, targets: string[]) {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [picked, setPicked] = useState<main.Branch | null>(null);
  // How many commits origin's branch has that the local one of its name lacks.
  const [behind, setBehind] = useState<Record<string, number>>({});
  const { state } = usePeerState();
  const outdated = useMemo(() => ignoresStart(targets, state.peers), [targets, state.peers]);

  const compare = useCallback((cwd: string, name: string) => {
    GitCommitCount(cwd, name, `origin/${name}`)
      .then((count: number) => setBehind((known) => (known[name] === count ? known : { ...known, [name]: count })))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setRepo(null);
    setBehind({});
    if (!enabled || !root) return;
    let live = true;
    Promise.all([GitStatus(root), ListBranches(root), GitDefaultBranch(root).catch(() => "")])
      .then(([status, branches, defaultBranch]) => {
        if (!live || !status?.isGitRepo) return;
        setRepo({ status, branches: branches ?? [], defaultBranch });
        const compared = new Set([defaultBranch, status.detached ? "" : status.branch]);
        for (const b of branches ?? []) if (!b.remote && compared.has(b.name)) compare(root, b.name);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [root, enabled, compare]);

  const choices = useMemo(
    () => (repo ? startChoices(repo.branches, repo.status, repo.defaultBranch, behind) : []),
    [repo, behind],
  );
  const from = outdated ? null : picked;

  const pick = (branch: main.Branch) => {
    if (!repo || !root) return;
    setPicked(startFrom(branch, repo.status));
    if (!branch.remote) compare(root, branch.name);
  };

  return {
    repo,
    choices,
    from,
    // The branch as the backend takes it: `main`, or `origin/main`.
    fromName: from ? branchKey(from) : undefined,
    outdated,
    note: repo && startNote({ ...repo, from, choices, behind }),
    pick,
    setPicked,
  };
}

export type WorktreeStart = ReturnType<typeof useWorktreeStart>;
