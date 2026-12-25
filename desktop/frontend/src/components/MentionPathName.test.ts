import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MentionPathName } from "./MentionPathName";

const text = (path: string) =>
  renderToStaticMarkup(createElement(MentionPathName, { path })).replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");

describe("MentionPathName", () => {
  it("puts the name before its folder", () => {
    expect(text("src/widgets/usage/UsageMeter.tsx")).toBe("|UsageMeter.tsx|src/widgets/usage|");
  });

  it("shows a file at the top with no folder", () => {
    expect(text("README.md")).toBe("|README.md|");
  });

  it("names a folder the same way, with or without its last slash", () => {
    expect(text("src/widgets")).toBe("|widgets|src|");
    expect(text("src/widgets/")).toBe("|widgets/|src|");
  });

  it("reads a Windows path", () => {
    expect(text("src\\widgets\\a.ts")).toBe("|a.ts|src\\widgets|");
  });
});
