import { describe, expect, it } from "vitest";
import type { MentionItem } from "./mentions";
import { folderStep, linesLabel, searchMentions, splitLines, type OtherFiles } from "./mentionSearch";

const file = (path: string, kind: MentionItem["kind"] = "file"): MentionItem => ({ kind, label: path, insert: path });
const dir = (path: string): MentionItem => file(path, "dir");

const pool = [
  file("src/content/docs/api/webhooks.mdx", "changed"),
  { kind: "project", label: "src", insert: "/home/dev/src" } as MentionItem,
  file("src/content/config.ts"),
  file("src/content/docs/api/auth.mdx"),
  file("src/content/docs/index.mdx"),
  file("src/contents.ts"),
  file("docs/notes:40"),
  dir("src/content/snippets/"),
  dir("src/content/docs/"),
  dir("src/content/docs/api/"),
];
const labels = (items: MentionItem[]) => items.map((it) => it.label);

describe("a folder in front of a slash", () => {
  it("lists what is directly in it, folders first", () => {
    expect(labels(searchMentions(pool, "src/content/"))).toEqual([
      "src/content/docs/",
      "src/content/snippets/",
      "src/content/config.ts",
    ]);
    expect(labels(searchMentions(pool, "SRC/content/docs/"))).toEqual(["src/content/docs/api/", "src/content/docs/index.mdx"]);
  });

  it("searches every level below it once more is typed", () => {
    expect(labels(searchMentions(pool, "src/content/auth"))).toEqual(["src/content/docs/api/auth.mdx"]);
    expect(labels(searchMentions(pool, "src/content/api/web"))).toEqual([]);
  });

  it("falls back to the usual search for a folder that is not there", () => {
    expect(labels(searchMentions(pool, "docs/api"))).toContain("src/content/docs/api/");
  });
});

describe("lines after a file's name", () => {
  it("keeps them on the row", () => {
    const [row] = searchMentions(pool, "webhooks.mdx:40");
    expect(row).toMatchObject({ insert: "src/content/docs/api/webhooks.mdx", lines: "40", tag: "line 40" });
    expect(searchMentions(pool, "webhooks.mdx:40-60")[0]).toMatchObject({ lines: "40-60", tag: "lines 40–60" });
  });

  it("still finds a file that has a colon in its name, first", () => {
    expect(searchMentions(pool, "notes:40")[0]).toEqual(file("docs/notes:40"));
  });

  it("keeps the list while the number is being typed", () => {
    expect(searchMentions(pool, "webhooks.mdx:")[0]).toEqual(pool[0]);
    expect(searchMentions(pool, "webhooks.mdx:40-")[0]).toMatchObject({ lines: "40" });
  });

  it("gives lines only to files", () => {
    expect(searchMentions(pool, "snippets:4")).toEqual([]);
  });

  it("reads one line, a range, and a column to leave out", () => {
    expect(splitLines("a.ts:12:4")).toEqual({ path: "a.ts", lines: "12" });
    expect(splitLines("a.ts:60-40")).toEqual({ path: "a.ts", lines: "60" });
    expect(splitLines("a.ts")).toBeNull();
    expect(linesLabel("7")).toBe("line 7");
  });
});

describe("another project's files", () => {
  const theirs: MentionItem[] = [
    { ...file("internal/api/session.go"), insert: "/p/auth/internal/api/session.go", search: "internal/api/session.go", from: "auth" },
    { ...dir("internal"), insert: "/p/auth/internal", search: "internal", step: "auth/internal", from: "auth" },
  ];
  const other = (frag: string): OtherFiles | null =>
    frag.startsWith("auth/") ? { items: theirs, rest: frag.slice(5) } : null;

  it("lists its top level at the slash and searches it after", () => {
    expect(labels(searchMentions(pool, "auth/", other))).toEqual(["internal"]);
    expect(labels(searchMentions(pool, "auth/sess", other))).toEqual(["internal/api/session.go"]);
  });

  it("names the project next to the line", () => {
    expect(searchMentions(pool, "auth/session.go:12", other)[0].tag).toBe("auth · line 12");
  });

  it("steps into its folders by the project's name", () => {
    expect(folderStep(theirs[1])).toBe("auth/internal/");
  });
});

describe("folderStep", () => {
  it("goes into folders only, and only where the mention can go on", () => {
    expect(folderStep(dir("src/content/"))).toBe("src/content/");
    expect(folderStep(file("src/a.ts"))).toBeNull();
    expect(folderStep(dir("my docs"))).toBeNull();
    expect(folderStep(undefined)).toBeNull();
  });
});
