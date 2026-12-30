// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { InlineNameEditor } from "./InlineNameEditor";
import { MemoryEditor } from "./MemoryEditor";
import { RenameInput } from "./RenameInput";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const IME = 229;

function press(field: ReactElement, key: string, keyCode: number) {
  act(() => root.render(field));
  const event = new KeyboardEvent("keydown", { key, keyCode, bubbles: true, cancelable: true });
  act(() => void host.querySelector("input, textarea")!.dispatchEvent(event));
}

it("leaves a name being typed alone while an input method has the key", () => {
  const onCommit = vi.fn();
  const onCancel = vi.fn();
  const field = <RenameInput initialValue="かい" onCommit={onCommit} onCancel={onCancel} />;
  press(field, "Enter", IME);
  press(field, "Escape", IME);
  expect(onCommit).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
  press(field, "Enter", 13);
  expect(onCommit).toHaveBeenCalledWith("かい", true);
});

it("leaves an account's new name alone while an input method has the key", () => {
  const onCommit = vi.fn();
  const onCancel = vi.fn();
  act(() =>
    root.render(<InlineNameEditor initial="Work" commitTitle="Save" onCommit={onCommit} onCancel={onCancel} />),
  );
  const input = host.querySelector("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "かい");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const hit = (key: string, keyCode: number) =>
    act(() => void input.dispatchEvent(new KeyboardEvent("keydown", { key, keyCode, bubbles: true, cancelable: true })));
  hit("Enter", IME);
  hit("Escape", IME);
  expect(onCommit).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
  hit("Enter", 13);
  expect(onCommit).toHaveBeenCalledWith("かい");
});

it("keeps a memory edit open when Escape only closes the word list", () => {
  const onCancel = vi.fn();
  const field = (
    <MemoryEditor
      edit={{ draft: "まとめ", baseline: "", theirs: null, marked: false }}
      zoom={1}
      saving={false}
      onChange={() => {}}
      onSave={() => {}}
      onAddMine={() => {}}
      onCancel={onCancel}
    />
  );
  press(field, "Escape", IME);
  expect(onCancel).not.toHaveBeenCalled();
  press(field, "Escape", 27);
  expect(onCancel).toHaveBeenCalledTimes(1);
});
