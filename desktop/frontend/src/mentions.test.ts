import { describe, expect, it } from "vitest";
import { keepSame, MENTION_TRIGGER, mentionGroup, rankMentions, refreshedMentions, type MentionItem } from "./mentions";

const frag = (line: string): string | null => {
  const m = MENTION_TRIGGER.exec(line);
  return m ? m[1] : null;
};

describe("MENTION_TRIGGER", () => {
  it("matches a bare @ and an @ after whitespace", () => {
    expect(frag("@")).toBe("");
    expect(frag("see @co")).toBe("co");
    expect(frag("  @foo/bar")).toBe("foo/bar");
  });

  it("takes the last @ on the line", () => {
    expect(frag("@a @b")).toBe("b");
  });

  it("does not trigger on an @ glued to preceding text (emails, versions)", () => {
    expect(frag("me@host")).toBeNull();
    expect(frag("pkg@1.2")).toBeNull();
  });

  it("triggers on an @ right after an image chip (￼ boundary)", () => {
    expect(frag("￼@")).toBe("");
    expect(frag("￼@co")).toBe("co");
    expect(frag("see ￼@foo")).toBe("foo");
  });

  it("closes once the fragment ends in a space", () => {
    expect(frag("@a b")).toBeNull();
  });
});

describe("rankMentions", () => {
  const projects: MentionItem[] = [
    { kind: "project", label: "lpm", insert: "/Users/me/lpm", detail: "/Users/me/lpm" },
    { kind: "duplicate", label: "lpm-2", insert: "/Users/me/lpm-2", detail: "/Users/me/lpm-2" },
  ];
  const files: MentionItem[] = [
    { kind: "file", label: "src/Composer.tsx", insert: "src/Composer.tsx" },
    { kind: "dir", label: "src/components", insert: "src/components" },
  ];
  const pool = [...projects, ...files];

  it("returns projects ahead of files for an empty fragment", () => {
    const out = rankMentions(pool, "");
    expect(out.map((m) => m.label)).toEqual([
      "lpm",
      "lpm-2",
      "src/Composer.tsx",
      "src/components",
    ]);
  });

  it("ranks a basename-prefix hit above a mere path substring", () => {
    const out = rankMentions(pool, "comp");
    expect(out[0].label).toBe("src/Composer.tsx");
  });

  it("filters out non-matches", () => {
    const out = rankMentions(pool, "lpm");
    expect(out.map((m) => m.label)).toEqual(["lpm", "lpm-2"]);
  });

  it("floats changed files above projects and plain files", () => {
    const changed: MentionItem = { kind: "changed", label: "src/App.tsx", insert: "src/App.tsx" };
    const out = rankMentions([...projects, changed, ...files], "");
    expect(out[0].label).toBe("src/App.tsx");
  });

  it("orders memory above changed files and projects", () => {
    const changed: MentionItem = { kind: "changed", label: "src/App.tsx", insert: "src/App.tsx" };
    const mem: MentionItem = {
      kind: "memory",
      label: "auth-refactor",
      insert: "auth-refactor",
      detail: "Auth refactor",
    };
    const out = rankMentions([...projects, mem, changed], "");
    expect(out.map((m) => m.kind)).toEqual(["memory", "changed", "project", "duplicate"]);
  });

  it("matches a memory session by name", () => {
    const mem: MentionItem = {
      kind: "memory",
      label: "auth-refactor",
      insert: "/Users/me/lpm/.lpm/memory/auth-refactor.md",
    };
    const out = rankMentions([...projects, mem, ...files], "auth");
    expect(out.map((m) => m.label)).toEqual(["auth-refactor"]);
  });

  it("ranks a matching branch by name", () => {
    const branch: MentionItem = { kind: "branch", label: "feat/composer", insert: "feat/composer" };
    const out = rankMentions([...projects, branch, ...files], "feat");
    expect(out[0].label).toBe("feat/composer");
  });

  it("orders a service log below projects but above branches and files", () => {
    const branch: MentionItem = { kind: "branch", label: "main", insert: "main" };
    const log: MentionItem = { kind: "service-log", label: "web", insert: "web", paneIndex: 0 };
    const out = rankMentions([branch, ...files, log, ...projects], "");
    expect(out.map((m) => m.kind)).toEqual([
      "project",
      "duplicate",
      "service-log",
      "branch",
      "file",
      "dir",
    ]);
  });

  it("matches a service log by name", () => {
    const log: MentionItem = { kind: "service-log", label: "api", insert: "api", paneIndex: 1 };
    const out = rankMentions([...projects, log, ...files], "api");
    expect(out.map((m) => m.label)).toEqual(["api"]);
  });

  it("ranks the terminal's own output above service logs", () => {
    const svc: MentionItem = { kind: "service-log", label: "web", insert: "web", paneIndex: 0 };
    const term: MentionItem = { kind: "terminal-log", label: "claude", insert: "claude" };
    const out = rankMentions([svc, term], "");
    expect(out.map((m) => m.kind)).toEqual(["terminal-log", "service-log"]);
  });

  it("surfaces every terminal on @ter — own labeled 'terminal', siblings by tab name", () => {
    const own: MentionItem = { kind: "terminal-log", label: "terminal", insert: "terminal", terminalId: "a" };
    const t1: MentionItem = { kind: "terminal-log", label: "Terminal 1", insert: "Terminal 1", terminalId: "b" };
    const out = rankMentions([own, t1], "ter");
    expect(out.map((m) => m.label)).toEqual(["terminal", "Terminal 1"]);
  });
});

describe("mentionGroup", () => {
  it("folds children behind one row carrying the count", () => {
    const a: MentionItem = { kind: "project", label: "a", insert: "/a" };
    const b: MentionItem = { kind: "project", label: "b", insert: "/b" };
    const row = mentionGroup("project", "Projects", "project", [a, b]);
    expect(row).toMatchObject({ kind: "project", label: "Projects", detail: "2 projects ›" });
    expect(row?.children).toEqual([a, b]);
    expect(mentionGroup("service-log", "Services", "service", [a])?.detail).toBe("1 service ›");
  });

  it("is null with nothing to fold", () => {
    expect(mentionGroup("service-log", "Services", "service", [])).toBeNull();
  });

  it("stacks group rows under Memory, above changed files, in the pool's order", () => {
    const changed: MentionItem = { kind: "changed", label: "x.ts", insert: "x.ts" };
    const memory = mentionGroup("memory", "Memory", "session", [{ kind: "memory", label: "m", insert: "m" }])!;
    const projects = mentionGroup("project", "Projects", "project", [{ kind: "project", label: "a", insert: "/a" }])!;
    const services = mentionGroup("service-log", "Services", "service", [{ kind: "service-log", label: "s", insert: "s" }])!;
    const terminals = mentionGroup("terminal-log", "Terminals", "terminal", [{ kind: "terminal-log", label: "t", insert: "t" }])!;
    const file: MentionItem = { kind: "file", label: "y.ts", insert: "y.ts" };
    const out = rankMentions([changed, memory, projects, services, terminals, file], "");
    expect(out.map((m) => m.label)).toEqual(["Memory", "Projects", "Services", "Terminals", "x.ts", "y.ts"]);
  });
});

const fileRow = (insert: string): MentionItem => ({ kind: "file", label: insert, insert });
const memoryGroup = (...names: string[]): MentionItem => ({
  kind: "memory",
  label: "Memory",
  insert: "memory",
  children: names.map((insert) => ({ kind: "memory", label: insert, insert })),
});

describe("refreshedMentions", () => {
  it("keeps the picked row when new ones land above it", () => {
    const next = refreshedMentions([fileRow("a.md"), fileRow("b.md"), fileRow("c.md")], null, fileRow("b.md"));
    expect(next.items.map((it) => it.insert)).toEqual(["a.md", "b.md", "c.md"]);
    expect(next.index).toBe(1);
  });

  it("starts from the top when the picked row is gone", () => {
    expect(refreshedMentions([fileRow("a.md")], null, fileRow("b.md")).index).toBe(0);
  });

  it("refreshes the group being looked at", () => {
    const old = memoryGroup("checkout");
    const next = refreshedMentions([memoryGroup("release", "checkout"), fileRow("a.md")], old, old.children![0]);
    expect(next.items.map((it) => it.insert)).toEqual(["release", "checkout"]);
    expect(next.index).toBe(1);
  });
});

describe("keepSame", () => {
  it("keeps the list it had when a read finds nothing new", () => {
    const prev = [fileRow("a.md"), fileRow("b.md")];
    expect(keepSame(prev, [fileRow("a.md"), fileRow("b.md")])).toBe(prev);
    const next = [fileRow("a.md"), fileRow("c.md")];
    expect(keepSame(prev, next)).toBe(next);
  });
});
