import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentTask, SeedSession } from "../seed/types";
import type { AgentStatus } from "./api";
import { startAgent, type AgentLaunchOptions } from "./session";

const NOW = 1_800_000_000_000;
const plain = (s: string) => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "");

const TASK: AgentTask = {
  prompt: "Rotate the JWT signing key",
  steps: [
    { kind: "thinking" },
    { kind: "tool", label: "Read", arg: "internal/auth/jwt.go", result: "122 lines" },
    { kind: "text", text: "Rotating the key with a grace window." },
  ],
};

function agent(launch: Partial<AgentLaunchOptions> = {}) {
  let out = "";
  const statuses: (AgentStatus | null)[] = [];
  const exit = vi.fn();
  const session = startAgent(
    { write: (data) => (out += data), status: (s) => statuses.push(s), exit, cols: () => 80 },
    { kind: "claude", project: "client-portal", cwd: "~/Projects/client-portal", ...launch },
  );
  return { session, statuses, exit, output: () => plain(out), last: () => statuses[statuses.length - 1] };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("an agent session", () => {
  it("reports no status while it waits for a first prompt", () => {
    const a = agent();
    expect(a.statuses).toEqual([null]);
    expect(a.output()).toContain("Claude Code v");
    expect(a.output()).toContain("※ Tip: lpm launched Claude in this project's root");
  });

  it("streams the project's task for a prompt that matches it", () => {
    const a = agent({ task: TASK, prompt: "  rotate the JWT signing KEY " });
    expect(a.last()).toEqual({ value: "Running", turnStart: NOW });
    vi.advanceTimersByTime(650);
    expect(a.output()).not.toContain("Read(internal/auth/jwt.go)");
    vi.advanceTimersByTime(380);
    expect(a.output()).toContain("⏺ Read(internal/auth/jwt.go)");
    expect(a.output()).toContain("⎿  Read 122 lines");
    vi.advanceTimersByTime(260 + 220);
    expect(a.output()).toContain("⏺ Rotating the key with a grace window.");
    expect(a.output()).toMatch(/✻ \w+ for 2s/);
    expect(a.last()).toEqual({ value: "Done", turnStart: NOW, endedAt: NOW + 1510 });
  });

  it("sends what is typed on Ctrl+Enter too", () => {
    const a = agent({ task: TASK });
    a.session.input(TASK.prompt);
    a.session.input("\x1b[13;5u");
    expect(a.last()).toEqual({ value: "Running", turnStart: NOW });
  });

  it("keeps a busy task working, then settles it", () => {
    const a = agent({ task: { ...TASK, keepBusy: true }, prompt: TASK.prompt });
    vi.advanceTimersByTime(20_000);
    expect(a.last()?.value).toBe("Running");
    expect(a.output()).toContain("Bash(make test)");
    vi.advanceTimersByTime(60_000);
    expect(a.output()).toContain("Done — make test is green.");
    expect(a.last()?.value).toBe("Done");
  });

  it("waits on the question a reply ends with, and a yes carries it out", () => {
    const a = agent({ kind: "codex", prompt: "fix the failing build" });
    vi.advanceTimersByTime(5000);
    expect(a.output()).toContain("I can draft a patch");
    expect(a.last()).toMatchObject({ value: "Waiting", turnStart: NOW });
    a.session.input("\x1b[200~yes\x1b[201~");
    a.session.input("\r");
    expect(a.last()?.value).toBe("Running");
    vi.advanceTimersByTime(5000);
    expect(a.output()).toContain("All three TODOs in this project are resolved");
    expect(a.last()?.value).toBe("Done");
  });

  it("lets go of the question a reply ends with on Esc, as Claude's dialog goes", () => {
    const a = agent({ kind: "codex", prompt: "fix the failing build" });
    vi.advanceTimersByTime(5000);
    expect(a.last()).toMatchObject({ value: "Waiting", turnStart: NOW });
    a.session.input("\x1b");
    expect(a.last()).toMatchObject({ value: "Done", turnStart: NOW });
    a.session.input("\x1b[200~yes\x1b[201~");
    a.session.input("\r");
    vi.advanceTimersByTime(5000);
    expect(a.output()).not.toContain("All three TODOs in this project are resolved");
  });

  it("answers anything but a yes afresh", () => {
    const a = agent({ kind: "codex", prompt: "fix the failing build" });
    vi.advanceTimersByTime(5000);
    a.session.input("what does this project do?\r");
    vi.advanceTimersByTime(5000);
    expect(a.output()).toContain("Fresh project — nothing indexed yet");
    expect(a.output()).not.toContain("All three TODOs");
    expect(a.last()?.value).toBe("Done");
  });

  it("puts Claude's question as a choice, and an answer's number carries the turn on", () => {
    const a = agent({ prompt: "fix the failing build" });
    vi.advanceTimersByTime(5000);
    expect(a.output()).toContain("Found 3 TODOs in this project. How should I handle them?");
    expect(a.output()).toContain("❯ 1. Patch them (Recommended)");
    expect(a.output()).toContain("  4. Chat about this");
    expect(a.last()).toMatchObject({ value: "Waiting", turnStart: NOW });
    a.session.input("x");
    expect(a.last()?.value).toBe("Waiting");
    a.session.input("1");
    expect(a.output()).toContain("· Found 3 TODOs in this project. How should I handle them? → Patch them");
    expect(a.last()).toMatchObject({ value: "Running", turnStart: NOW });
    vi.advanceTimersByTime(5000);
    expect(a.output()).toContain("All three TODOs in this project are resolved");
    expect(a.last()?.value).toBe("Done");
  });

  it("ends the turn on a question put away with Esc", () => {
    const a = agent({ prompt: "fix the failing build" });
    vi.advanceTimersByTime(5000);
    a.session.input("\x1b");
    vi.advanceTimersByTime(100);
    expect(a.output()).toContain("User declined to answer questions");
    expect(a.output()).not.toContain("All three TODOs");
    expect(a.last()?.value).toBe("Done");
  });

  it("reopens a finished session with its turn drawn in full", () => {
    const seed: SeedSession = { kind: "claude", task: TASK, state: "done", ageMs: 52_000 };
    const a = agent({ resume: seed });
    expect(a.statuses).toEqual([{ value: "Done", turnStart: NOW - 52_000, endedAt: NOW }]);
    expect(a.output()).toContain("❯ Rotate the JWT signing key");
    expect(a.output()).toContain("⏺ Rotating the key with a grace window.");
    expect(a.output()).toMatch(/✻ \w+ for 52s/);
  });

  it("reopens a session mid-task, which carries on from there", () => {
    const seed: SeedSession = { kind: "claude", task: TASK, state: "running", ageMs: 90_000, shown: 2 };
    const a = agent({ resume: seed });
    expect(a.last()).toEqual({ value: "Running", turnStart: NOW - 90_000 });
    expect(a.output()).toContain("⏺ Read(internal/auth/jwt.go)");
    expect(a.output()).not.toContain("Rotating the key with a grace window.");
    vi.advanceTimersByTime(3000);
    expect(a.output()).toContain("⏺ Rotating the key with a grace window.");
    expect(a.last()?.value).toBe("Done");
  });

  it("reopens a session stopped on a question, which a yes answers", () => {
    const seed: SeedSession = {
      kind: "codex",
      state: "waiting",
      ageMs: 240_000,
      task: {
        prompt: "Upgrade the payments SDK",
        steps: [
          { kind: "tool", label: "Read", arg: "package.json", result: "48 lines" },
          { kind: "text", text: "v5 drops the legacy charge API. Want me to migrate both call sites?" },
        ],
      },
      answer: {
        steps: [
          { kind: "tool", label: "Edit", arg: "src/pay.ts", result: "+12 -9" },
          { kind: "text", text: "Migrated both call sites." },
        ],
      },
    };
    const a = agent({ kind: "codex", resume: seed });
    expect(a.statuses).toEqual([{ value: "Waiting", turnStart: NOW - 240_000 }]);
    expect(a.output()).toContain("Want me to migrate both call sites?");
    a.session.input("go ahead\r");
    vi.advanceTimersByTime(2000);
    expect(a.output()).toContain("• Edited pay.ts (+12 -9)");
    expect(a.output()).toContain("• Migrated both call sites.");
    expect(a.last()?.value).toBe("Done");
  });

  it("queues a prompt sent mid-turn and runs it once the turn lands", () => {
    const a = agent({ prompt: "hello" });
    a.session.input("run the tests\r");
    expect(a.statuses.filter((s) => s?.value === "Running")).toHaveLength(1);
    vi.advanceTimersByTime(1200);
    expect(a.statuses.filter((s) => s?.value === "Running")).toHaveLength(2);
    vi.advanceTimersByTime(3000);
    expect(a.output()).toContain("Bash(make test)");
    expect(a.last()?.value).toBe("Done");
  });

  it("gives back what's queued on ↑, for Ctrl+U to empty the box", () => {
    const a = agent({ prompt: "hello" });
    a.session.input("run the tests\r");
    a.session.input("then push\r");
    a.session.input("\x1b[A");
    a.session.input("\x15".repeat(40));
    vi.advanceTimersByTime(4000);
    expect(a.statuses.filter((s) => s?.value === "Running")).toHaveLength(1);
    expect(a.output()).not.toContain("Bash(make test)");
  });

  it("stops a running turn on Ctrl+C and Esc", () => {
    const a = agent({ prompt: "explain this project" });
    vi.advanceTimersByTime(700);
    a.session.input("\x03");
    expect(a.output()).toContain("Interrupted · What should Claude do instead?");
    expect(a.last()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(a.output()).not.toContain("Fresh project");
    expect(a.exit).not.toHaveBeenCalled();

    a.session.input("explain it again\r");
    expect(a.last()?.value).toBe("Running");
    a.session.input("\x1b");
    expect(a.last()).toBeNull();
  });

  it("empties the prompt on two quick Escs, as Claude Code does", () => {
    const running = (a: ReturnType<typeof agent>) => a.statuses.filter((s) => s?.value === "Running").length;
    const a = agent({ prompt: "hello" });
    a.session.input("run the tests\r");
    a.session.input("\x1b");
    a.session.input("\x1b");
    vi.advanceTimersByTime(100);
    a.session.input("\x1b");
    a.session.input("\r");
    expect(running(a)).toBe(1);

    const b = agent({ prompt: "hello" });
    b.session.input("run the tests\r");
    b.session.input("\x1b");
    b.session.input("\x1b");
    vi.advanceTimersByTime(1000);
    b.session.input("\x1b");
    b.session.input("\r");
    expect(running(b)).toBe(2);
  });

  it("exits on a second Ctrl+C at an empty prompt, or on /exit", () => {
    const a = agent();
    a.session.input("draft\x03");
    a.session.input("\x03");
    expect(a.output()).toContain("Press Ctrl-C again to exit");
    vi.advanceTimersByTime(2500);
    a.session.input("\x03");
    expect(a.exit).not.toHaveBeenCalled();
    a.session.input("\x03");
    expect(a.exit).toHaveBeenCalledOnce();
    expect(a.last()).toBeNull();

    const b = agent({ kind: "codex" });
    b.session.input("/exit\r");
    expect(b.exit).toHaveBeenCalledOnce();
    expect(b.output()).toContain("To continue this session, run codex resume");
  });

  it("folds Codex's reads into one Explored block and rules off its answer", () => {
    const a = agent({ kind: "codex", prompt: "what does this project do?" });
    vi.advanceTimersByTime(5000);
    expect(a.output()).toMatch(/• Explored\s+└ Read README\.md\s+Read README\.md\s+List \./);
    expect(a.output()).toMatch(/─ Worked for \ds ─+\s+• Fresh project/);
  });

  it("answers the /model and /effort lpm's model picker sends", () => {
    const a = agent({ model: "fable", effort: "high" });
    expect(a.output()).toContain("Fable 5 with high effort · Claude Max");
    a.session.input("/model opus\r");
    a.session.input("/effort max\r");
    expect(a.output()).toContain("⎿  Set model to Opus 4.8");
    expect(a.output()).toContain("⎿  Set effort level to max for this session");
    expect(a.output()).toContain("· Opus 4.8 ·");
    expect(a.statuses).toEqual([null]);
  });

  it("turns Ultracode on and off at the level the session runs", () => {
    const a = agent({ model: "opus", effort: "high" });
    const label = /─ \S*ultracode\S* ─/;
    a.session.input("/effort ultracode\r");
    expect(a.output()).toMatch(/⎿ {2}Ultracode on \(this session only\): dynamic workflows on every task\. Effort\s+stays high\./);
    expect(a.output()).toMatch(label);
    const before = a.output().length;
    a.session.input("/effort ultracode off\r");
    expect(a.output()).toContain("⎿  Ultracode off. Effort stays high.");
    expect(a.output().slice(before)).not.toMatch(label);
  });

  it("edits the prompt line and sends what it ends up holding", () => {
    const a = agent();
    a.session.input("helo");
    a.session.input("\x1b[D");
    a.session.input("l\x1b[F!\x7f");
    a.session.input("\r");
    expect(a.output()).toContain("❯ hello");
    expect(a.last()?.value).toBe("Running");
  });

  it("folds a long paste into a placeholder but answers what it holds", () => {
    const a = agent();
    a.session.input("\x1b[200~Context:\rthe build is red\rsince this morning\rplease fix the bug\x1b[201~");
    a.session.input("\r");
    expect(a.output()).toContain("❯ [Pasted text #1 +3 lines]");
    vi.advanceTimersByTime(5000);
    expect(a.output()).toContain("How should I handle them?");
    expect(a.last()?.value).toBe("Waiting");
  });

  it("shows a pasted image path as an image", () => {
    const a = agent();
    a.session.input("\x1b[200~ /tmp/shot.png \x1b[201~");
    expect(a.output()).toContain("[Image #1]");
  });
});
