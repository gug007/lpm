import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ deleteMessage: vi.fn(), restoreMessage: vi.fn(), toast: vi.fn(), error: vi.fn() }));
vi.mock("./store/messageHistory", () => ({ deleteMessage: mocks.deleteMessage, restoreMessage: mocks.restoreMessage }));
vi.mock("./notifications/toast", () => ({ toast: Object.assign(mocks.toast, { error: mocks.error }) }));

import { deleteMessageWithUndo } from "./messageDelete";
import type { HistoryMessage } from "./store/messageHistory";

const kept = (id: string) => ({ id, text: "Fix the pricing page", favorite: true, at: 5, seq: 2, originalProject: "app" });
const lastToast = () => mocks.toast.mock.calls.at(-1)!;

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.restoreMessage.mockResolvedValue(undefined);
});

it("undo puts back the very message that was deleted", async () => {
  mocks.deleteMessage.mockResolvedValue(kept("m1"));
  await deleteMessageWithUndo(kept("m1"), "project");
  const [title, opts] = lastToast();
  expect(title).toBe("Message deleted");
  expect(opts.description).toBe("“Fix the pricing page”");
  expect(opts.action.label).toBe("Undo");
  opts.action.onClick();
  expect(mocks.restoreMessage).toHaveBeenCalledWith(kept("m1"));
});

it("gives each message its own Undo, even when two read the same", async () => {
  mocks.deleteMessage.mockImplementation(async (id: string) => kept(id));
  await deleteMessageWithUndo(kept("m2"), "project");
  await deleteMessageWithUndo(kept("m3"), "project");
  const [first, second] = mocks.toast.mock.calls.map(([, opts]) => opts.id);
  expect(first).not.toBe(second);
});

it("deletes a message clicked twice once, and again after Undo", async () => {
  mocks.deleteMessage.mockResolvedValue(kept("m4"));
  await Promise.all([deleteMessageWithUndo(kept("m4"), "project"), deleteMessageWithUndo(kept("m4"), "project")]);
  expect(mocks.deleteMessage).toHaveBeenCalledTimes(1);
  lastToast()[1].action.onClick();
  await vi.waitFor(async () => {
    await deleteMessageWithUndo(kept("m4"), "project");
    expect(mocks.deleteMessage).toHaveBeenCalledTimes(2);
  });
});

it("offers no Undo when the computer it was on can't put it back", async () => {
  mocks.deleteMessage.mockResolvedValue(null);
  await deleteMessageWithUndo(kept("m5"), "project");
  expect(lastToast()[1].action).toBeUndefined();
});

it("deletes a prompt on every computer it was sent on, and undo puts each back", async () => {
  mocks.deleteMessage.mockImplementation(async (id: string) => kept(id));
  const parts = [kept("m7"), kept("peer-0a1b2c3d-m8")] as unknown as HistoryMessage[];
  await deleteMessageWithUndo({ ...kept("m7"), parts }, "all");
  expect(mocks.deleteMessage.mock.calls).toEqual([["m7", "all"], ["peer-0a1b2c3d-m8", "all"]]);
  lastToast()[1].action.onClick();
  expect(mocks.restoreMessage.mock.calls.map(([message]) => message.id)).toEqual(["m7", "peer-0a1b2c3d-m8"]);
});

it("says when it couldn't be deleted", async () => {
  mocks.deleteMessage.mockRejectedValue("the computer isn't connected");
  await deleteMessageWithUndo(kept("m6"), "project");
  expect(mocks.toast).not.toHaveBeenCalled();
  expect(mocks.error).toHaveBeenCalledWith("Couldn't delete the message: the computer isn't connected");
});
