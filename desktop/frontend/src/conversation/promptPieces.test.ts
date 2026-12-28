import { describe, expect, it } from "vitest";
import type { ChipSpec } from "../components/composerChips";
import { formatQuote } from "../components/composerQuote";
import { fencedBlock } from "../mentionGitCapture";
import { closeCut, promptPieces } from "./promptPieces";

const none = () => ({ projects: new Map<string, ChipSpec>(), saved: new Map<string, ChipSpec>() });

const shape = (text: string, ctx = none()) =>
  promptPieces(text, ctx).map((piece) => {
    switch (piece.kind) {
      case "text":
        return `text:${piece.text}`;
      case "command":
        return `command:${piece.name}`;
      case "code":
        return `code(${piece.lang}):${piece.code}`;
      case "quote":
        return `quote:${piece.text}`;
      case "chip":
        return `chip(${piece.spec.kind}):${piece.spec.label}`;
    }
  });

describe("closeCut", () => {
  const cut = (text: string, at: number) => `${text.slice(0, at)}…`;

  it("closes the fence it was cut inside", () => {
    const text = "Why?\napi service logs:\n```\nGET /api 500\nGET /api 200\n```\nFix it";
    expect(closeCut(cut(text, 40), [])).toBe(`${text.slice(0, 40)}\n\`\`\``);
    expect(closeCut(cut(text, text.length - 2), [])).toBeNull();
    expect(closeCut("Only words…", [])).toBeNull();
  });

  it("puts back the paste it was cut inside", () => {
    const paste = Array.from({ length: 60 }, (_, i) => `10:${i} order saved`).join("\n");
    expect(closeCut(cut(`Count:\n${paste}`, 500), ["other", paste])).toBe(`Count:\n${paste}`);
    expect(closeCut(cut(`Count:\n${paste} and more words`, paste.length + 12), [paste])).toBeNull();
  });
});

describe("promptPieces", () => {
  it("leaves plain words alone", () => {
    expect(shape("Rename useKept\nand update the tests")).toEqual(["text:Rename useKept\nand update the tests"]);
  });

  it("takes fenced code out of the words, with its language", () => {
    expect(shape("Why does this throw?\n```ts\nconst a = b!.c;\n```\nThanks")).toEqual([
      "text:Why does this throw?",
      "code(ts):const a = b!.c;",
      "text:Thanks",
    ]);
  });

  it("keeps an unclosed fence as words", () => {
    expect(shape("see ```ts\nconst a")).toEqual(["text:see ```ts\nconst a"]);
  });

  it("turns captured logs and commits back into chips, fences and all", () => {
    const logs = fencedBlock("api service logs", "> next build\n```\nType error");
    expect(shape(`Fix the failing build\n${logs}`)).toEqual([
      "text:Fix the failing build\n",
      "chip(service):api",
    ]);
  });

  it("reads lines quoted from a reply as a quote", () => {
    const text = `${formatQuote("The migration drops the table\nbefore it copies the rows")}Is that safe?`;
    expect(shape(text)).toEqual([
      "quote:The migration drops the table\nbefore it copies the rows",
      "text:Is that safe?",
    ]);
  });

  it("reads a leading slash command, not a path", () => {
    expect(shape("/lpm-memory auth-refactor")).toEqual(["command:/lpm-memory", "text: auth-refactor"]);
    expect(shape("/figma:figma-use")).toEqual(["command:/figma:figma-use"]);
    expect(shape("/Users/me/app is slow")).toEqual(["text:/Users/me/app is slow"]);
  });

  it("draws mentions the composer chipped, except inside code", () => {
    const projects = new Map<string, ChipSpec>([["@/Users/me/api", { kind: "project", label: "api" }]]);
    const ctx = { projects, saved: new Map<string, ChipSpec>() };
    expect(shape("Make @/Users/me/api match", ctx)).toEqual(["text:Make ", "chip(project):api", "text: match"]);
    expect(shape("```\ncd @/Users/me/api\n```", ctx)).toEqual(["code():cd @/Users/me/api"]);
  });

  it("reads a \">\" after a command or a mention as typed, and one that starts a line as a quote", () => {
    const projects = new Map<string, ChipSpec>([["@/Users/me/api", { kind: "project", label: "api" }]]);
    const ctx = { projects, saved: new Map<string, ChipSpec>() };
    expect(shape("/review > 3 files")).toEqual(["command:/review", "text: > 3 files"]);
    expect(shape("/review\n> 3 files")).toEqual(["command:/review", "quote:3 files"]);
    expect(shape("Is @/Users/me/api > web?\n> yes", ctx)).toEqual([
      "text:Is ",
      "chip(project):api",
      "text: > web?",
      "quote:yes",
    ]);
  });
});
