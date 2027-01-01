import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GitChangedFiles, GitRecentCommits, ListBranches, ListDirFiles } from "../../bridge/commands";
import { useAppStore } from "../store/app";
import { useBranchPr } from "../store/branchPr";
import { isDuplicate, type ProjectInfo } from "../types";
import { keepSame, mentionGroup, rankMentions, type MentionItem } from "../mentions";
import { gitMentionRows } from "../mentionGitRows";
import { searchMentions } from "../mentionSearch";
import { loadIssueMentions } from "../issues";
import { toSlash, windowsRules } from "../path";
import { findParentProject, projectDisplayName } from "../components/ProjectNameDisplay";
import { isPeerRoot } from "../peer/markers";
import { useBranchMention } from "./useBranchMention";
import { useComputerMentions } from "./useComputerMentions";
import { useNoteMentions } from "./useNoteMentions";
import { useOtherProjectFiles } from "./useOtherProjectFiles";
import { runsHere } from "../computerMentions";
import { agentMentionItems, type AgentTab } from "../agentMentions";

const RECENT_COMMITS = 20;

interface DirFileEntry {
  path: string;
  isDir: boolean;
}

interface ChangedFileEntry {
  path: string;
  status: string;
  staged: boolean;
}

interface BranchEntry {
  name: string;
  committerDate: number;
  remote?: string;
}

// The Projects group's rows: projects here only. Another computer's project
// carries a peer-marked root an agent here can't use; its computer's row offers
// it instead.
export function projectMentionItems(projects: ProjectInfo[]): MentionItem[] {
  const present = new Set(projects.map((p) => p.name));
  return projects
    .filter((p) => !isPeerRoot(p.root))
    .map((p) => ({
      kind: isDuplicate(p, present) ? "duplicate" : "project",
      label: projectDisplayName(p, findParentProject(p, projects)),
      insert: p.root,
      detail: p.root,
    }));
}

// Sources the "@" autocomplete: the live project list (projects + duplicates),
// the target project's running services, and the composer's own terminal — all
// read from in-memory state — the other computers an agent in a project here
// can reach (useComputerMentions), a listing of the terminal's working dir, and, when
// the cwd is a git repo, its working-tree changes, branches, recent commits, the
// whole uncommitted diff, the branch's pull request, and the repository's open
// issues (which the backend asks the forge for every two minutes at most). The backend-backed
// sources are re-read each time the editor regains focus (via the returned
// `refresh`), so files, branches, and working-tree changes edited outside the app
// surface without remounting the tab; files and branches keep their previous list
// until the fresh one lands (no flicker to empty) while the changed-file set,
// which tracks the working tree most closely, is always re-read. A per-cwd cache
// seeds the initial list on activation so a first "@" never waits on the backend.
// Every backend source is gated by `active` (the composer is focused), so a
// background composer never pays for the walk or a git call.
export function useMentions(
  cwd: string,
  projectName: string,
  terminals: AgentTab[],
  ownTerminalId: string,
  active: boolean,
  // Caller-supplied rows for a bare "@" — the composer passes its Memory group
  // row here, so the menu offers it without this hook owning a second source.
  extraItems: MentionItem[] = [],
  // Caller-supplied rows that join the pool only once a fragment is typed —
  // the composer's individual memory sessions, which the bare "@" folds behind
  // the group row but "@<name>" must still find.
  searchItems: MentionItem[] = [],
) {
  const projects = useAppStore((s) => s.projects);
  const project = useMemo(
    () => projects.find((p) => p.name === projectName),
    [projects, projectName],
  );
  const computers = useComputerMentions(active && runsHere(project));
  const refreshComputers = computers.refresh;
  const { row: branchRow, refresh: refreshBranch } = useBranchMention(cwd, active);
  const { find: otherFiles, readFor: readOtherFiles } = useOtherProjectFiles(projects, project, active);
  const { group: notesRow, find: findNotes, readFor: readNotes } = useNoteMentions(projectName, active);
  const [files, setFiles] = useState<MentionItem[]>([]);
  const [changed, setChanged] = useState<MentionItem[]>([]);
  const [branches, setBranches] = useState<MentionItem[]>([]);
  const [commits, setCommits] = useState<MentionItem[]>([]);
  const [issues, setIssues] = useState<MentionItem[]>([]);
  const fileCache = useRef(new Map<string, MentionItem[]>());
  const branchCache = useRef(new Map<string, MentionItem[]>());
  const commitCache = useRef(new Map<string, MentionItem[]>());
  const issueCache = useRef(new Map<string, MentionItem[]>());
  // Bumped on every cwd/active change; a fetch tags itself with the value live
  // when it started and drops its result once the stamp has moved on (the
  // successor to the old `cancelled` cleanup flag, but one that also invalidates
  // in-flight fetches across a `refresh`). A refresh reuses the current stamp, so
  // a fetch already running for this cwd stays valid.
  const generation = useRef(0);
  // Per-source in-flight guard, holding the generation a fetch is running for (or
  // null). A refresh coalesces against a fetch already running for the same
  // generation; a fetch for a superseded generation is left to drop on its own.
  const filesInFlight = useRef<number | null>(null);
  const branchesInFlight = useRef<number | null>(null);
  const changedInFlight = useRef<number | null>(null);
  const commitsInFlight = useRef<number | null>(null);
  const issuesInFlight = useRef<number | null>(null);

  const loadFiles = useCallback((dir: string, gen: number) => {
    if (filesInFlight.current === gen) return;
    filesInFlight.current = gen;
    void (async () => {
      try {
        const list = (await ListDirFiles(dir)) as DirFileEntry[];
        if (generation.current !== gen) return;
        const slash = windowsRules(dir);
        const items: MentionItem[] = list.map((e) => {
          const path = slash ? toSlash(e.path, true) : e.path;
          return { kind: e.isDir ? "dir" : "file", label: path, insert: path };
        });
        fileCache.current.set(dir, items);
        setFiles((prev) => keepSame(prev, items));
      } catch {
        // Keep the previous list rather than flickering the menu to empty.
      } finally {
        if (filesInFlight.current === gen) filesInFlight.current = null;
      }
    })();
  }, []);

  const loadBranches = useCallback((dir: string, gen: number) => {
    if (branchesInFlight.current === gen) return;
    branchesInFlight.current = gen;
    void (async () => {
      try {
        const list = (await ListBranches(dir)) as BranchEntry[];
        if (generation.current !== gen) return;
        const seen = new Set<string>();
        const items: MentionItem[] = [];
        for (const b of list) {
          if (seen.has(b.name)) continue;
          seen.add(b.name);
          items.push({ kind: "branch", label: b.name, insert: b.name });
        }
        branchCache.current.set(dir, items);
        setBranches(items);
      } catch {
        // Keep the previous list rather than flickering the menu to empty.
      } finally {
        if (branchesInFlight.current === gen) branchesInFlight.current = null;
      }
    })();
  }, []);

  const loadCommits = useCallback((dir: string, gen: number) => {
    if (commitsInFlight.current === gen) return;
    commitsInFlight.current = gen;
    void (async () => {
      try {
        const list = await GitRecentCommits(dir, RECENT_COMMITS);
        if (generation.current !== gen) return;
        const items: MentionItem[] = list.map((c) => ({
          kind: "commit",
          label: `${c.hash} ${c.subject}`,
          insert: c.hash,
          detail: `${c.author} · ${c.date}`,
        }));
        commitCache.current.set(dir, items);
        setCommits(items);
      } catch {
        // Keep the previous list rather than flickering the menu to empty.
      } finally {
        if (commitsInFlight.current === gen) commitsInFlight.current = null;
      }
    })();
  }, []);

  const loadIssues = useCallback((dir: string, gen: number) => {
    if (issuesInFlight.current === gen) return;
    issuesInFlight.current = gen;
    void (async () => {
      try {
        const items = await loadIssueMentions(dir);
        if (generation.current !== gen) return;
        issueCache.current.set(dir, items);
        setIssues(items);
      } catch {
        // Keep the previous list rather than flickering the menu to empty.
      } finally {
        if (issuesInFlight.current === gen) issuesInFlight.current = null;
      }
    })();
  }, []);

  const loadChanged = useCallback((dir: string, gen: number) => {
    if (changedInFlight.current === gen) return;
    changedInFlight.current = gen;
    void (async () => {
      try {
        const list = (await GitChangedFiles(dir)) as ChangedFileEntry[];
        if (generation.current !== gen) return;
        const items: MentionItem[] = list.map((e) => ({ kind: "changed", label: e.path, insert: e.path }));
        setChanged((prev) => keepSame(prev, items));
      } catch {
        if (generation.current === gen) setChanged([]);
      } finally {
        if (changedInFlight.current === gen) changedInFlight.current = null;
      }
    })();
  }, []);

  useEffect(() => {
    generation.current += 1;
    const gen = generation.current;
    if (!active || !cwd) {
      setFiles([]);
      setChanged([]);
      setBranches([]);
      setCommits([]);
      setIssues([]);
      return;
    }
    const cachedFiles = fileCache.current.get(cwd);
    if (cachedFiles) setFiles(cachedFiles);
    else loadFiles(cwd, gen);
    const cachedBranches = branchCache.current.get(cwd);
    if (cachedBranches) setBranches(cachedBranches);
    else loadBranches(cwd, gen);
    const cachedCommits = commitCache.current.get(cwd);
    if (cachedCommits) setCommits(cachedCommits);
    else loadCommits(cwd, gen);
    // Another checkout's numbers would read the wrong issues here.
    const cachedIssues = issueCache.current.get(cwd);
    setIssues(cachedIssues ?? []);
    if (!cachedIssues) loadIssues(cwd, gen);
    loadChanged(cwd, gen);
    // Bump the stamp on unmount too, so a fetch still in flight then drops its
    // result instead of setting state on a gone component.
    return () => {
      generation.current += 1;
    };
  }, [cwd, active, loadFiles, loadBranches, loadCommits, loadIssues, loadChanged]);

  // Just the files, read again at each "@": the agent may have made some since
  // the editor gained focus.
  const refreshFiles = useCallback(() => {
    if (!active || !cwd) return;
    loadChanged(cwd, generation.current);
    loadFiles(cwd, generation.current);
    void refreshBranch();
  }, [active, cwd, loadChanged, loadFiles, refreshBranch]);

  // What the "@" fragment being typed needs read: the files at a bare "@",
  // another project's once its name and a slash are in front.
  const readFor = useCallback(
    (frag: string) => {
      if (frag === "") refreshFiles();
      readOtherFiles(frag);
      void readNotes(frag);
    },
    [refreshFiles, readOtherFiles, readNotes],
  );

  // Re-read the backend sources on demand (the editor regaining focus). Reuses
  // the current generation so a fetch already running for this cwd is not
  // duplicated, and keeps the shown lists in place until fresh data replaces them.
  const refresh = useCallback(() => {
    refreshComputers();
    refreshFiles();
    if (!active || !cwd) return;
    const gen = generation.current;
    loadBranches(cwd, gen);
    loadCommits(cwd, gen);
    loadIssues(cwd, gen);
  }, [active, cwd, refreshFiles, loadBranches, loadCommits, loadIssues, refreshComputers]);

  const projectItems = useMemo(() => projectMentionItems(projects), [projects]);

  // One entry per running service. Only a running project has live panes,
  // and a service's index here is the pane index GetServiceLogs captures by — the
  // same `project.services` list TerminalView streams from, so the two stay
  // aligned. Empty (no rows) when the project is stopped.
  const serviceItems = useMemo<MentionItem[]>(() => {
    const services = project?.running ? (project.services ?? []) : [];
    return services.map((s, i) => ({
      kind: "service-log",
      label: s.name,
      insert: s.name,
      detail: s.cmd,
      paneIndex: i,
    }));
  }, [project]);

  // One entry per terminal tab in the project, each capturing its own xterm
  // scrollback by id at pick time (a background tab's session stays alive, so a
  // sibling's logs are reachable without switching to it). The composer's own
  // terminal is labeled "terminal" — found by typing what you'd expect, with its
  // tab name as detail; the others go by their tab name so they're nameable too.
  const terminalItems = useMemo<MentionItem[]>(
    () =>
      terminals.map((t) => {
        const own = t.id === ownTerminalId;
        return {
          kind: "terminal-log",
          label: own ? "terminal" : t.label,
          insert: own ? "terminal" : t.label,
          detail: own ? t.label || undefined : "terminal output",
          terminalId: t.id,
        };
      }),
    [terminals, ownTerminalId],
  );

  // The project's other agents, named for this tab's agent to wait on or ask
  // about. An SSH project's agents run where lpm's commands don't reach.
  const agentItems = useMemo<MentionItem[]>(
    () => (project?.isRemote ? [] : agentMentionItems(terminals, ownTerminalId)),
    [project?.isRemote, terminals, ownTerminalId],
  );

  // The branch's pull request as the terminal footer last found it, so the menu
  // adds no `gh` call of its own.
  const pr = useBranchPr((s) => (active && project ? s.entries[project.root]?.pr : null)) ?? null;

  const gitRows = useMemo(() => gitMentionRows(changed.length, branchRow, pr), [changed, branchRow, pr]);

  // A changed file is also in the plain file list; keep only the richer "changed"
  // entry so the path isn't offered twice.
  const plainFiles = useMemo(() => {
    const changedPaths = new Set(changed.map((c) => c.insert));
    return files.filter((f) => !changedPaths.has(f.insert));
  }, [changed, files]);

  // A bare "@" folds each bulky source behind one group row (projects,
  // services, terminals — memory arrives folded via `extraItems`), stacked
  // under Memory above the working-tree changes and files. A typed
  // fragment searches the individual rows instead, with branches riding at the
  // tail so they never flood the unfiltered menu. Both pools are built once per
  // source change rather than per keystroke; rankMentions orders by group, so a
  // source's array position only breaks intra-group ties.
  const groupRows = useMemo<MentionItem[]>(
    () =>
      [
        notesRow,
        mentionGroup("project", "Projects", "project", projectItems),
        ...computers.groups,
        mentionGroup("service-log", "Services", "service", serviceItems),
        mentionGroup("terminal-log", "Terminals", "terminal", terminalItems),
        mentionGroup("agent", "Agents", "agent", agentItems),
        mentionGroup("issue", "Issues", "open issue", issues),
        mentionGroup("commit", "Commits", "commit", commits),
      ].filter((g): g is MentionItem => g !== null),
    [notesRow, projectItems, computers.groups, terminalItems, agentItems, serviceItems, issues, commits],
  );
  const barePool = useMemo(
    () => [...gitRows, ...changed, ...extraItems, ...groupRows, ...plainFiles],
    [gitRows, changed, extraItems, groupRows, plainFiles],
  );
  const searchPool = useMemo(
    () => [
      ...gitRows,
      ...changed,
      ...searchItems,
      ...projectItems,
      ...computers.places,
      ...terminalItems,
      ...agentItems,
      ...serviceItems,
      ...plainFiles,
      ...issues,
      ...branches,
      ...commits,
    ],
    [
      gitRows,
      changed,
      searchItems,
      projectItems,
      computers.places,
      terminalItems,
      agentItems,
      serviceItems,
      plainFiles,
      issues,
      branches,
      commits,
    ],
  );

  const filter = useCallback(
    (frag: string) =>
      frag.trim() ? [...searchMentions(searchPool, frag, otherFiles), ...findNotes(frag)] : rankMentions(barePool, frag),
    [barePool, searchPool, otherFiles, findNotes],
  );

  return { filter, refresh, readFor };
}
