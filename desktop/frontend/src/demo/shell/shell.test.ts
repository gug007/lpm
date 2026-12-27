import { describe, expect, it, vi } from "vitest";
import type { AgentSession } from "../agents/api";
import { createShell, type ShellContext } from "./shell";

const plain = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");

function shell(overrides: Partial<ShellContext> = {}) {
  let out = "";
  const exit = vi.fn();
  const ctx: ShellContext = {
    cwd: "~/Projects/saas-app",
    entries: () => [
      { name: "src", isDir: true },
      { name: "package.json", isDir: false },
    ],
    services: () => [],
    git: () => ({ branch: "feat/billing", changes: [{ path: "src/billing.ts", status: "modified" }] }),
    launch: () => null,
    ran: vi.fn(),
    serviceLog: () => [{ text: "ready", at: 10 }],
    ...overrides,
  };
  const sh = createShell({ write: (data) => (out += data), exit }, ctx);
  return { sh, ctx, exit, output: () => plain(out) };
}

describe("demo shell", () => {
  it("goes into a folder of the project, and says where it is", () => {
    const moved = vi.fn();
    const { sh, output } = shell({ folderAt: (from, to) => (to === "src" ? `${from}/src` : null), moved });
    sh.input("cd src\rpwd\rcd nope\r");
    expect(moved.mock.calls).toEqual([["~/Projects/saas-app/src"]]);
    expect(output()).toContain("/Users/you/Projects/saas-app/src");
    expect(output()).toContain("cd: no such file or directory: nope");
  });

  it("edits the line and runs it on Enter", () => {
    const { sh, output, ctx } = shell();
    sh.input("lsx\x7f\r");
    expect(output()).toContain("lsx\b \b\r\n\x1b]7703;ls\x07src  package.json\r\n\x1b]7704;0\x07");
    expect(ctx.ran).toHaveBeenCalledWith("ls");
  });

  it("keeps a pasted command of several lines at the prompt until Enter", () => {
    const { sh, ctx } = shell();
    sh.start();
    sh.input("\x1b[200~git status &&\r  ls\x1b[201~");
    expect(ctx.ran).not.toHaveBeenCalled();
    sh.input("\r");
    expect(ctx.ran).toHaveBeenCalledWith("git status &&\n  ls");
  });

  it("reads on past a newline inside quotes, as a shell does", () => {
    const { sh, ctx } = shell();
    sh.input(`claude 'I'\\''m stuck:\n\nport 3000' -p "a \\" b\nc"\r`);
    expect(ctx.ran).toHaveBeenCalledTimes(1);
    expect(ctx.ran).toHaveBeenCalledWith(`claude 'I'\\''m stuck:\n\nport 3000' -p "a \\" b\nc"`);
  });

  it("reports the project's working tree", () => {
    const { sh, output } = shell();
    sh.input("git status\r");
    expect(output()).toContain("On branch feat/billing");
    expect(output()).toContain("src/billing.ts");
  });

  it("points an unknown command at what the demo can run", () => {
    const { sh, output } = shell();
    sh.input("rm -rf /\r");
    expect(output()).toContain("command not found: rm");
  });

  it("hands the terminal to an agent until it exits", () => {
    const agent: AgentSession = { input: vi.fn(), dispose: vi.fn() };
    let exitAgent = () => {};
    const { sh, output } = shell({
      launch: (input, exit) => {
        exitAgent = exit;
        return input.startsWith("claude") ? agent : null;
      },
    });
    sh.input("claude\rhello");
    expect(agent.input).toHaveBeenCalledWith("hello");
    exitAgent();
    sh.input("pwd\r");
    expect(output()).toContain("/Users/you/Projects/saas-app");
  });

  it("runs a dev server until Ctrl+C", () => {
    vi.useFakeTimers();
    const { sh, output } = shell();
    sh.input("npm run dev\r");
    vi.advanceTimersByTime(20);
    expect(output()).toContain("ready");
    sh.input("\x03");
    expect(output()).toMatch(/\^C\r\n.*saas-app/);
    vi.useRealTimers();
  });
});
