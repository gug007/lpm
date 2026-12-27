import type { AgentSession } from "../agents/api";
import type { SeedLine, SeedService } from "../seed/types";
import { BLUE, BOLD, CLEAR, CYAN, GRAY, GREEN, RED, RESET, lineText, lines } from "../ansi";

export interface ShellIO {
  write: (data: string) => void;
  exit: (code: number) => void;
}

export interface ShellContext {
  cwd: string;
  entries: (folder: string) => { name: string; isDir: boolean }[];
  // The folder `cd` goes to from `folder`, or null for one that isn't in the project.
  folderAt?: (folder: string, to: string) => string | null;
  moved?: (folder: string) => void;
  services: () => SeedService[];
  git: () => { branch: string; changes: { path: string; status: string }[] } | null;
  // Starts the agent CLI an input line names, or returns null for anything else.
  launch: (input: string, exit: () => void) => AgentSession | null;
  ran: (input: string) => void;
  /** The line that holds the terminal, or null once it is back at its prompt. */
  busy?: (line: string | null) => void;
  serviceLog: (svc: SeedService | null) => SeedLine[];
}

export interface Shell {
  start: () => void;
  input: (data: string) => void;
  resize: () => void;
  stop: () => void;
}

const HINT = `${GRAY}This is the lpm demo terminal. Try claude, codex, ls, git status or npm run dev.${RESET}`;
const DEV_CMD = /^(npm run dev|npm start|pnpm dev|yarn dev|bun dev)$/;

// Whether the line stops inside a quote, where a shell reads on past the
// newline, as through the prompt lpm starts an agent with.
function inQuote(line: string): boolean {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "\\" && quote !== "'") i++;
    else if (quote ? ch === quote : ch === "'" || ch === '"') quote = quote ? "" : ch;
  }
  return quote !== "";
}

function gitStatus(git: ReturnType<ShellContext["git"]>): string {
  if (!git) return lines("fatal: not a git repository (or any of the parent directories): .git");
  if (!git.changes.length) return lines(`On branch ${git.branch}`, "nothing to commit, working tree clean");
  return lines(
    `On branch ${git.branch}`,
    "Changes not staged for commit:",
    `  ${GRAY}(use "git add <file>..." to update what will be committed)${RESET}`,
    ...git.changes.map((c) => `\t${RED}${(c.status + ":").padEnd(12)}${c.path}${RESET}`),
    "",
  );
}

const PASTE_ON = "\x1b[?2004h";
const PASTE_START = "\x1b[200~";
const PASTE_END = "\x1b[201~";
// What lpm's shell hooks write around a command (shellwrap.rs).
const startMark = (command: string) => `\x1b]7703;${command}\x07`;
const endMark = (code: number) => `\x1b]7704;${code}\x07`;

export function createShell(io: ShellIO, ctx: ShellContext): Shell {
  let folder = ctx.cwd;
  let line = "";
  let agent: AgentSession | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let foreground = false;
  // Inside a bracketed paste, which zsh asks for at its prompt: a line break
  // there stays in the line rather than running it.
  let pasting = false;

  const promptText = () => `${GREEN}${BOLD}➜${RESET}  ${CYAN}${BOLD}${folder.split("/").pop() || folder}${RESET} `;
  const prompt = () => io.write(`${PASTE_ON}${promptText()}`);
  // Read through a call: a line run mid-loop can hand the terminal to an agent.
  const activeAgent = () => agent;

  function cancel() {
    timers.forEach(clearTimeout);
    timers = [];
    if (foreground) ctx.busy?.(null);
    foreground = false;
  }

  function runService(input: string) {
    const svc = ctx.services().find((s) => s.cmd === input) ?? null;
    foreground = true;
    ctx.busy?.(input);
    for (const l of ctx.serviceLog(svc)) timers.push(setTimeout(() => io.write(`${lineText(l)}\r\n`), l.at));
  }

  function run(input: string) {
    if (input) {
      ctx.ran(input);
      io.write(startMark(input.replace(/\s+/g, " ").slice(0, 200)));
    }
    let code = 0;
    const [cmd = "", ...rest] = input.split(/\s+/);
    const launched = input ? ctx.launch(input, () => {
      agent = null;
      io.write(endMark(0));
      prompt();
    }) : null;
    if (launched) {
      agent = launched;
      return;
    }
    if (DEV_CMD.test(input) || ctx.services().some((s) => s.cmd === input)) return runService(input);
    switch (cmd) {
      case "":
        break;
      case "cd": {
        const next = ctx.folderAt ? ctx.folderAt(folder, rest[0] ?? "") : folder;
        if (next === null) {
          code = 1;
          io.write(lines(`cd: no such file or directory: ${rest[0]}`));
        } else {
          folder = next;
          ctx.moved?.(folder);
        }
        break;
      }
      case "clear":
        io.write(CLEAR);
        break;
      case "ls":
        io.write(lines(ctx.entries(folder).map((e) => (e.isDir ? `${BLUE}${BOLD}${e.name}${RESET}` : e.name)).join("  ")));
        break;
      case "pwd":
        io.write(lines(folder.replace(/^~/, "/Users/you")));
        break;
      case "echo":
        io.write(lines(rest.join(" ")));
        break;
      case "whoami":
        io.write(lines("you"));
        break;
      case "date":
        io.write(lines(new Date().toString()));
        break;
      case "git":
        io.write(rest[0] === "status" ? gitStatus(ctx.git()) : rest[0] === "branch" ? lines(`* ${ctx.git()?.branch ?? "main"}`) : lines(HINT));
        break;
      case "help":
        io.write(lines(HINT));
        break;
      case "exit":
        return io.exit(0);
      default:
        code = 127;
        io.write(lines(`zsh: command not found: ${cmd}`, HINT));
    }
    if (input) io.write(endMark(code));
    prompt();
  }

  function input(data: string) {
    if (agent) return agent.input(data);
    const text = data;
    for (let i = 0; i < text.length; i++) {
      const handedOff = activeAgent();
      if (handedOff) return handedOff.input(text.slice(i));
      const ch = text[i];
      const marker = text.startsWith(PASTE_START, i) || text.startsWith(PASTE_END, i);
      if (marker) {
        pasting = text.startsWith(PASTE_START, i);
        i += PASTE_START.length - 1;
      } else if ((ch === "\r" || ch === "\n") && (pasting || inQuote(line))) {
        line += "\n";
        io.write("\r\n");
        if (ch === "\r" && text[i + 1] === "\n") i++;
      } else if (ch === "\x03") {
        const stopped = foreground;
        cancel();
        line = "";
        io.write(`^C\r\n${stopped ? endMark(130) : ""}`);
        prompt();
      } else if (foreground) {
        continue;
      } else if (ch === "\x1b") {
        const seq = text.slice(i).match(/^\x1b(\[[0-9;?]*[ -/]*[@-~]|O.|.)/);
        i += (seq?.[0].length ?? 1) - 1;
      } else if (ch === "\r" || ch === "\n") {
        const submitted = line.trim();
        line = "";
        io.write("\r\n");
        run(submitted);
        if (ch === "\r" && text[i + 1] === "\n") i++;
      } else if (ch === "\x7f" || ch === "\b") {
        if (line) {
          line = line.slice(0, -1);
          io.write("\b \b");
        }
      } else if (ch === "\x04") {
        if (!line) io.exit(0);
      } else if (ch >= " ") {
        line += ch;
        io.write(ch);
      }
    }
  }

  return {
    start: prompt,
    input,
    resize: () => agent?.resize?.(),
    stop: () => {
      cancel();
      agent?.dispose();
      agent = null;
    },
  };
}
