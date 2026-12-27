// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  edit: vi.fn(async () => {}),
  save: vi.fn(),
  sendNow: vi.fn(async () => {}),
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return {
    ...Object.fromEntries(names.map((name) => [name, async () => null])),
    SendLaterEdit: mocks.edit,
    SendLaterSave: mocks.save,
    SendLaterSendNow: mocks.sendNow,
  };
});
vi.mock("../notifications/toast", () => ({ toast: mocks.toast }));

import { editScheduled } from "../sendLater/actions";
import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { mountComposer, TERMINAL } from "./mountComposer";

const item: ScheduledPrompt = {
  id: "p1",
  projectName: "web",
  historyKey: TERMINAL,
  terminalLabel: "Claude",
  agent: "claude",
  text: "Check the docs [Image #1]",
  images: { 1: "/pics/a.png" },
  dueAt: Date.now() + 60 * 60_000,
  createdAt: 1,
  state: "scheduled",
  kind: "time",
  force: false,
  repeatMs: 86_400_000,
};

let box: Awaited<ReturnType<typeof mountComposer>>;
const bar = () => [...document.querySelectorAll("[role=status]")].find((el) => el.textContent?.startsWith("Editing"));
const named = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(text));

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.save.mockImplementation(async (_id: string, text: string, images: Record<string, string>) => ({ ...item, text, images }));
  useSendLater.setState({ items: [item], loaded: true, sender: true });
  box = await mountComposer({ agent: "claude" });
  await act(async () => editScheduled(item));
});
afterEach(() => box.unmount());

describe("editing a scheduled prompt", () => {
  it("says when it goes out and holds it on the schedule", () => {
    expect(mocks.edit.mock.calls).toEqual([["p1", true]]);
    expect(bar()?.textContent).toMatch(/, then every day$/);
    expect(box.prompt()).toEqual({ text: item.text, images: item.images });
    expect(box.button("Save")).not.toBeNull();
  });

  it("saves the new words with ↵, sending nothing", async () => {
    await box.type(" and list them");
    await box.press("Enter");
    expect(mocks.save).toHaveBeenCalledWith("p1", "Check the docs [Image #1] and list them", item.images);
    expect(mocks.toast.success.mock.calls[0][0]).toMatch(/^Saved for .*, then every day$/);
    expect(box.sent).toEqual([]);
    expect(box.prompt().text).toBe("");
    expect(bar()).toBeUndefined();
  });

  it("puts it back as it was with Cancel", async () => {
    await box.type(" and more");
    await box.click(named("Cancel"));
    expect(mocks.edit).toHaveBeenLastCalledWith("p1", false);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(box.prompt().text).toBe("");
    expect(bar()).toBeUndefined();
  });

  it("can't save an empty prompt, and still edits it", async () => {
    await act(async () => {
      box.editor().replaceChildren();
      box.editor().dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContent" }));
    });
    expect(box.button("Save")?.disabled).toBe(true);
    await box.press("Enter");
    expect(mocks.save).not.toHaveBeenCalled();
    expect(bar()).toBeDefined();
  });

  it("keeps the words when they couldn't be saved", async () => {
    mocks.save.mockRejectedValue("disk full");
    await box.press("Enter");
    expect(mocks.toast.error).toHaveBeenCalledWith("Couldn't save it: disk full");
    expect(box.prompt().text).toBe(item.text);
    expect(bar()).toBeDefined();
  });

  it("sends it now from the menu, saved first", async () => {
    await box.type("!");
    await box.click(box.button("More send options"));
    expect(named("Send later")).toBeUndefined();
    await box.click(named("Send now"));
    expect(mocks.save).toHaveBeenCalledWith("p1", `${item.text}!`, item.images);
    expect(mocks.sendNow).toHaveBeenCalledWith("p1");
  });

  it("opens the same prompt once", async () => {
    await act(async () => editScheduled(item));
    expect(document.querySelectorAll("[role=tab]")).toHaveLength(0);
    expect(box.prompt().text).toBe(item.text);
  });

  it("is an ordinary prompt once the schedule no longer has it", async () => {
    await act(async () => useSendLater.setState({ items: [] }));
    expect(bar()).toBeUndefined();
    expect(box.button("Save")).toBeNull();
  });
});
