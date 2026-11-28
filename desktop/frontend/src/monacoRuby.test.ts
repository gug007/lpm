// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import type * as monacoNs from "monaco-editor";
import { balanceRubyEnds } from "./monacoRuby";

const SOURCE = ["x = if ready", "  1", "end", "def ok", "  :ok", "end"].join("\n");

let monaco: typeof monacoNs;
let language: monacoNs.languages.IMonarchLanguage;

beforeAll(async () => {
  monaco = await import("monaco-editor");
  ({ language } = await import("monaco-editor/esm/vs/basic-languages/ruby/ruby.js"));
});

function tokenizeAs(id: string, grammar: monacoNs.languages.IMonarchLanguage) {
  monaco.languages.register({ id });
  monaco.languages.setMonarchTokensProvider(id, grammar);
  return monaco.editor.tokenize(SOURCE, id).map((line) => line.map((token) => token.type));
}

describe("balanceRubyEnds", () => {
  it("is still needed: Monaco's grammar pops an empty stack at an unopened end", () => {
    expect(() => tokenizeAs("ruby-shipped", language)).toThrow("trying to pop an empty stack");
  });

  it("colours every end as a keyword and keeps closing real blocks", () => {
    const lines = tokenizeAs("ruby-balanced", balanceRubyEnds(language));
    expect(lines[2]).toEqual(["keyword.ruby"]);
    expect(lines[3][0]).toBe("keyword.def.ruby");
    expect(lines[5]).toEqual(["keyword.def.ruby"]);
  });
});
