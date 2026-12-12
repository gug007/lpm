import type * as monacoNs from "monaco-editor";
import { describe, expect, it } from "vitest";
import { wholeFileChange } from "./wholeFileChange";

const model = (text: string) => ({ getValueLength: () => text.length }) as monacoNs.editor.ITextModel;
const pair = (original: string, modified: string) => ({
  original: model(original),
  modified: model(modified),
});

describe("wholeFileChange", () => {
  it("tells a new or deleted file from an edited one", () => {
    expect(wholeFileChange(pair("", "a\n"))).toBe("added");
    expect(wholeFileChange(pair("a\n", ""))).toBe("deleted");
    expect(wholeFileChange(pair("a\n", "b\n"))).toBeNull();
    expect(wholeFileChange(pair("", ""))).toBeNull();
  });
});
