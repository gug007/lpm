// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Pulls in the Tauri bridge, which reads its globals at load.
vi.mock("./terminal-utils", () => ({ ansiColors: { brightBlue: "#5c9dff" } }));

import { insertPlainText } from "./composerEditKeys";
import { caretOffsetInSerialized, placeCaretAtSerializedOffset, serializeEditor, setEditorContent } from "./composerEditor";
import { fillPickedSpot, hasPickedSpot, markPickedSpot } from "./composerPickedSpot";

const BLOCK = "Pull request #21:\n```\nFix cart totals\n```\n";

let root: HTMLElement;

beforeEach(() => {
  root = document.createElement("div");
  root.contentEditable = "true";
  document.body.append(root);
});

afterEach(() => root.remove());

const write = (text: string) => {
  setEditorContent(root, text);
  placeCaretAtSerializedOffset(root, text.length);
};

const pick = (text: string) => {
  write(text);
  return markPickedSpot(root)!;
};

describe("a picked mention whose text loads later", () => {
  it("takes the fragment's place when nothing was typed since", () => {
    const spot = pick("Fix @cart");
    expect(fillPickedSpot(root, spot, BLOCK)).toBe(true);
    expect(serializeEditor(root)).toBe(`Fix ${BLOCK}`);
    expect(caretOffsetInSerialized(root)).toBe(`Fix ${BLOCK}`.length);
  });

  it("keeps what was typed since, with the caret after it", () => {
    const spot = pick("Fix @cart");
    insertPlainText(root, " and add a test");
    expect(fillPickedSpot(root, spot, BLOCK)).toBe(true);
    expect(serializeEditor(root)).toBe(`Fix ${BLOCK} and add a test`);
    expect(caretOffsetInSerialized(root)).toBe(serializeEditor(root).length);
  });

  it("finds the fragment after a line break or an edit before it", () => {
    const spot = pick("Fix @cart");
    insertPlainText(root, "\nThen email ada@example.com");
    placeCaretAtSerializedOffset(root, 0);
    insertPlainText(root, "Please: ");
    expect(fillPickedSpot(root, spot, BLOCK)).toBe(true);
    expect(serializeEditor(root)).toBe(`Please: Fix ${BLOCK}\nThen email ada@example.com`);
    expect(caretOffsetInSerialized(root)).toBe("Please: ".length);
  });

  it("only takes the fragment out when nothing could be read", () => {
    const spot = pick("Fix @cart");
    insertPlainText(root, " and add a test");
    fillPickedSpot(root, spot, "");
    expect(serializeEditor(root)).toBe("Fix  and add a test");
  });

  it("changes nothing once the fragment was deleted", () => {
    const spot = pick("Fix @cart");
    expect(hasPickedSpot(root, spot)).toBe(true);
    write("Something else @home");
    expect(hasPickedSpot(root, spot)).toBe(false);
    expect(fillPickedSpot(root, spot, BLOCK)).toBe(false);
    expect(serializeEditor(root)).toBe("Something else @home");
  });
});
