import { buildClaudeResumeCmd, isAgentSessionProvider } from "../../agentSession";
import { buildCodexResumeCmd } from "../../codexResume";
import { buildOpenCodeResumeCmd } from "../../openCodeResume";
import type { AgentStatus } from "../agents/api";
import { parseLaunch } from "../agents/parse";
import { startAgent } from "../agents/session";
import { noteTerminalSession } from "../agents/turnFiles";
import { copyConversation } from "../agents/transcript";
import type { CommandMap } from "../backend";
import { emitEvent, replayOnListen } from "../ipc";
import type { AgentKind, SeedSession } from "../seed/types";
import { createShell, type Shell } from "../shell/shell";
import { continuedRun } from "./continuedRuns";
import { dirEntries } from "./files";
import { joinAbs, normalizePath, relTo } from "../../path";
import { announceTurnEnd } from "../tour/turnEnd";
import { GENERIC_DEV_LOG } from "./services";
import { movePaneStatus, setAgentStatus, statusKey } from "./status";
import { attachSeededTodoTab } from "./todos";
import { HOME, agentAction, project, projects, record } from "./state";

interface Terminal {
  project: string;
  shell: Shell;
  // Output since it started, in the order it was written, for a pane that attaches later.
  chunks: string[];
  size: number;
  cols: number;
  agent?: AgentKind;
  folder: string;
  command?: { line: string; since: number };
}

interface PersistedTerminals {
  projects: Record<string, unknown>;
}

const MAX_SCROLLBACK = 200_000;
// The width a pane has until it is first shown (xterm's own), which a tab that
// opens behind another one keeps.
const UNSEEN_COLS = 80;
const terminals = new Map<string, Terminal>();
const counters = new Map<string, number>();
// The agent conversations a seeded tab reopens, by the id its resume command names.
const seeded = new Map<string, { pane: string; session: SeedSession }>();
let saved: PersistedTerminals = { projects: {} };

const eventSafe = (s: string) => s.replace(/[^\p{L}\p{N}_-]/gu, "_");
const folderIn = (root: string, folder: string) => (folder === root ? "" : relTo(folder, root));
const seedPane = (name: string, kind: AgentKind) => `${eventSafe(name)}-${kind}-seed`;
const sessionIdOf = (name: string, kind: AgentKind) => `${eventSafe(name)}-${kind}-session`;

export function agentsIn(projectName: string): AgentKind[] {
  return [...terminals.values()].flatMap((t) => (t.project === projectName && t.agent ? [t.agent] : []));
}

function seededStatus(s: SeedSession): AgentStatus {
  const now = Date.now();
  return s.state === "done"
    ? { value: "Done", turnStart: now - s.ageMs, endedAt: now }
    : { value: s.state === "running" ? "Running" : "Waiting", turnStart: now - s.ageMs };
}

function launchCmds(kind: AgentKind | undefined, cmd: string, sessionId?: string) {
  if (kind === "claude") {
    const id = sessionId ?? crypto.randomUUID();
    return { startCmd: `claude --session-id ${id}`, resumeCmd: buildClaudeResumeCmd(cmd, id) };
  }
  if (kind === "codex" && sessionId) return { startCmd: cmd, resumeCmd: buildCodexResumeCmd(cmd, sessionId) };
  if (kind === "opencode" && sessionId) return { startCmd: cmd, resumeCmd: buildOpenCodeResumeCmd(cmd, sessionId) };
  return { startCmd: cmd };
}

/** The seeded tab a session belongs to. */
export const seededSession = (sessionId: string): SeedSession | undefined => seeded.get(sessionId)?.session;

// Every seeded agent tab: listed in the sidebar from the start, and reopened
// with its conversation once its project is first shown.
export function seedTerminals(): void {
  seeded.clear();
  saved = { projects: {} };
  for (const p of projects.values()) {
    const tabs = (p.sessions ?? []).flatMap((session) => {
      const action = agentAction(p, session.kind);
      if (!action) return [];
      const id = sessionIdOf(p.name, session.kind);
      const pane = seedPane(p.name, session.kind);
      seeded.set(id, { pane, session });
      setAgentStatus(p.name, pane, statusKey(session.kind, id, pane), seededStatus(session));
      return [
        {
          label: action.label,
          emoji: action.emoji,
          color: action.color,
          actionName: action.name,
          keptId: pane,
          ...launchCmds(session.kind, action.cmd, id),
        },
      ];
    });
    if (!tabs.length) continue;
    saved.projects[p.name] = {
      detailView: "terminal",
      panes: { kind: "leaf", activeTabIdx: tabs.length - 1, tabs },
    };
  }
}

function close(id: string): void {
  terminals.get(id)?.shell.stop();
  terminals.delete(id);
  replayOnListen(`pty-output-${id}`, null);
}

function spawn({ projectName, cwd: start }: Record<string, unknown>): string {
  const name = String(projectName);
  const n = (counters.get(name) ?? 0) + 1;
  counters.set(name, n);
  const id = `${eventSafe(name)}-${n}`;
  const root = project(name)?.root ?? HOME;
  const cwd = start ? normalizePath(joinAbs(root, String(start))) : root;
  const event = `pty-output-${id}`;
  const t: Terminal = { project: name, shell: null as unknown as Shell, chunks: [], size: 0, cols: UNSEEN_COLS, folder: cwd };
  const write = (data: string) => {
    t.chunks.push(data);
    t.size += data.length;
    if (t.size > MAX_SCROLLBACK * 2) {
      const kept = t.chunks.join("").slice(-MAX_SCROLLBACK);
      t.chunks = [kept];
      t.size = kept.length;
    }
    emitEvent(event, data);
  };
  t.shell = createShell(
    {
      write,
      exit: (code) => {
        close(id);
        emitEvent(`pty-exit-${id}`, code);
      },
    },
    {
      cwd,
      entries: (folder) => dirEntries(project(name)?.files ?? {}, folderIn(root, folder)),
      folderAt: (folder, to) => {
        if (!to) return root;
        const next = normalizePath(joinAbs(folder, to));
        return next === root || dirEntries(project(name)?.files ?? {}, folderIn(root, next)).length > 0 ? next : null;
      },
      moved: (folder) => {
        t.folder = folder;
        emitEvent("terminal-command", { id, folder, at: Date.now() });
      },
      busy: (line) => {
        t.command = line === null ? undefined : { line, since: Date.now() };
        if (line === null) told.delete(id);
        if (line === null) emitEvent("terminal-command", { id, code: 130, folder: t.folder, at: Date.now() });
      },
      services: () => project(name)?.services ?? [],
      git: () => project(name)?.git ?? null,
      ran: (input) => record("command", name, input),
      serviceLog: (svc) => (svc?.log.length ? svc.log : GENERIC_DEV_LOG),
      launch: (input, exit) => {
        const cmd = parseLaunch(input);
        if (!cmd) return null;
        const p = project(name);
        const fork = cmd.resumeId && cmd.sessionId !== cmd.resumeId ? cmd.sessionId : undefined;
        const sessionId = fork ?? cmd.resumeId ?? cmd.sessionId ?? crypto.randomUUID();
        const resumed = cmd.resumeId ? seeded.get(cmd.resumeId) : undefined;
        if (fork && cmd.resumeId) {
          copyConversation(cmd.resumeId, fork);
          if (resumed) seeded.set(fork, { pane: id, session: resumed.session });
        }
        if (resumed) {
          movePaneStatus(name, resumed.pane, id);
          attachSeededTodoTab(name, id, `${cmd.kind}/${sessionId}`);
        }
        const key = statusKey(cmd.kind, sessionId, id);
        noteTerminalSession(id, sessionId);
        if (isAgentSessionProvider(cmd.kind)) {
          emitEvent("agent-session", { project: name, paneId: id, provider: cmd.kind, sessionId });
        }
        t.agent = cmd.kind;
        let last: AgentStatus["value"] | undefined;
        return startAgent(
          {
            write,
            status: (status) => {
              setAgentStatus(name, id, key, status);
              if (last === "Running" && status && status.value !== "Running") {
                announceTurnEnd(name, cmd.kind, status.value === "Done" ? "done" : "waiting");
              }
              last = status?.value;
            },
            stopped: () => emitEvent("agent-stop-key", { terminalId: id }),
            exit: () => {
              t.agent = undefined;
              exit();
            },
            cols: () => t.cols,
          },
          {
            kind: cmd.kind,
            project: name,
            tab: id,
            cwd: t.folder,
            reply: p?.reply,
            task: agentAction(p, cmd.kind)?.task,
            prompt: cmd.prompt || undefined,
            model: cmd.model,
            effort: cmd.effort,
            sessionId,
            resume: resumed?.session ?? continuedRun(cmd.resumeId),
          },
        );
      },
    },
  );
  terminals.set(id, t);
  replayOnListen(event, () => t.chunks.join(""));
  t.shell.start();
  return id;
}

// The terminals whose command was asked to say when it ends.
const told = new Set<string>();

// Input with any non-ASCII character arrives hex-encoded after this marker
// (terminal-io.ts), which the real backend decodes in pty.rs.
const HEX_MARKER = "\x00HEX:";

function decodeInput(data: string): string {
  if (!data.startsWith(HEX_MARKER)) return data;
  const hex = data.slice(HEX_MARKER.length);
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return new TextDecoder().decode(bytes);
}

// The demo is one window, so the window showing a terminal controls it, and
// its pane's size reaches the agent drawing into it.
const thisWindow = ({ realmKind, realmId, label }: Record<string, unknown>) => ({
  kind: String(realmKind),
  id: String(realmId),
  label: String(label),
});

export const terminalCommands: CommandMap = {
  terminal_claim_control: thisWindow,
  terminal_present_control: thisWindow,
  start_terminal: spawn,
  start_terminal_with_cwd_env: spawn,
  start_terminal_for_restore: spawn,
  start_terminal_for_config: (args) => {
    const action = project(String(args.projectName))?.actions.find((a) => a.name === args.terminalName);
    const cmd = action?.cmd ?? String(args.terminalName);
    return { id: spawn(args), ...launchCmds(parseLaunch(cmd)?.kind, cmd) };
  },
  // The shells a Mac with Homebrew's fish has; zsh is the login shell.
  list_shells: () => ({
    shells: [
      { id: "/bin/zsh", label: "zsh", detail: "/bin/zsh", login: true },
      { id: "/bin/bash", label: "bash", detail: "/bin/bash", login: false },
      { id: "/opt/homebrew/bin/fish", label: "fish", detail: "/opt/homebrew/bin/fish", login: false },
    ],
    default: "/bin/zsh",
  }),
  write_terminal: ({ id, data }) => {
    terminals.get(String(id))?.shell.input(decodeInput(String(data)));
    return null;
  },
  resize_terminal: ({ id, cols }) => {
    const t = terminals.get(String(id));
    if (t && Number(cols) > 0 && Number(cols) !== t.cols) {
      t.cols = Number(cols);
      t.shell.resize();
    }
    return null;
  },
  stop_terminal: ({ id }) => {
    close(String(id));
    return null;
  },
  terminal_folder: ({ id }) => terminals.get(String(id))?.folder ?? null,
  running_commands: () =>
    [...terminals].flatMap(([id, { project, command }]) =>
      command ? [{ id, project, command: command.line, since: command.since, told: true }] : [],
    ),
  set_tell_when: ({ terminalId, on }) => {
    if (on) told.add(String(terminalId));
    else told.delete(String(terminalId));
    return null;
  },
  tell_when_waiting: ({ terminalId }) => told.has(String(terminalId)),
  terminal_exists: ({ id }) => terminals.has(String(id)),
  load_terminals: () => saved,
  save_terminals: ({ c }) => {
    saved = c as PersistedTerminals;
    return null;
  },
};
