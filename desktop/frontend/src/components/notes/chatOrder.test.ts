import { expect, it } from "vitest";
import { bumpChat, pinChat, sortChats } from "./chatOrder";

const chat = (id: string, updatedAt: number, pinned = false) => ({ id, title: id, createdAt: 0, updatedAt, pinned });
const ids = (chats: { id: string }[]) => chats.map((c) => c.id);

it("lists pinned chats first, then the most recently written to", () => {
  expect(ids(sortChats([chat("a", 1), chat("b", 3), chat("c", 2, true), chat("d", 0, true)]))).toEqual(["c", "d", "b", "a"]);
});

it("keeps a chat from before pins, which has no pinned field, with the unpinned ones", () => {
  const old = { id: "old", title: "old", createdAt: 0, updatedAt: 9 };
  expect(ids(sortChats([old, chat("p", 1, true)]))).toEqual(["p", "old"]);
});

it("moves a chat written to above the unpinned ones only", () => {
  const chats = [chat("p", 1, true), chat("b", 3), chat("a", 2)];
  expect(ids(bumpChat(chats, "a", 10))).toEqual(["p", "a", "b"]);
  expect(bumpChat(chats, "a", 10)[1].updatedAt).toBe(10);
});

it("pins a chat to the top and puts it back by its last note when unpinned", () => {
  const chats = [chat("b", 3), chat("a", 2)];
  const pinned = pinChat(chats, "a", true);
  expect(ids(pinned)).toEqual(["a", "b"]);
  expect(pinned[0].updatedAt).toBe(2);
  expect(ids(pinChat(pinned, "a", false))).toEqual(["b", "a"]);
});

it("leaves the list alone for a chat it doesn't hold", () => {
  const chats = [chat("a", 1)];
  expect(pinChat(chats, "gone", true)).toBe(chats);
});
