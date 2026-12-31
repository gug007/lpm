// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { KeySaved } from "../generate";

vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { KeyNote, type KeyOutcome } from "./KeyNote";
import { OpenAIKeyField } from "./OpenAIKeyField";

let host: HTMLDivElement;
let root: Root;
const save = vi.fn<(key: string) => Promise<KeySaved | null>>();
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);
const press = (name: string) => act(async () => button(name)!.click());
const field = () => host.querySelector("input");
const type = (text: string) =>
  act(async () => {
    const input = field()!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

function Row() {
  const [note, setNote] = useState<KeyOutcome | null>(null);
  return (
    <>
      {note && <KeyNote note={note} />}
      <OpenAIKeyField saved onSave={save} onClear={async () => {}} note={note} onNote={setNote} who="Google Cloud" />
    </>
  );
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  save.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Row />));
  await press("Replace");
  await type(" AIza-half ");
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("keeps a refused key in the field with the reason, until it's changed", async () => {
  save.mockRejectedValue("Google refused this key, so it wasn't saved. Paste the whole key.");
  await press("Save");
  expect(save).toHaveBeenCalledWith("AIza-half");
  expect(host.textContent).toContain("Google refused this key");
  expect(field()!.value).toBe(" AIza-half ");
  expect(field()!.getAttribute("aria-invalid")).toBe("true");
  await type("AIza-whole");
  expect(host.textContent).not.toContain("refused");
});

it("says it's checking, and saves once", async () => {
  let answer = (_: KeySaved) => {};
  save.mockReturnValue(new Promise((done) => (answer = done)));
  await press("Save");
  expect(button("Checking…")!.disabled).toBe(true);
  await act(async () => answer({ checked: true }));
  expect(save).toHaveBeenCalledOnce();
  expect(host.textContent).toBe("Saved");
});

it("saves a key nobody could check, and says so", async () => {
  save.mockResolvedValue({ checked: false });
  await press("Save");
  expect(host.textContent).toContain("Saved, but not checked: Google Cloud didn't answer.");
});

it("takes a connected computer's older lpm at its word", async () => {
  save.mockResolvedValue(null);
  await press("Save");
  expect(host.textContent).toBe("Saved");
});
