import { expect, it, vi } from "vitest";
import { loadBackTo, saysWords } from "./loadBack";
import type { ConversationItem, ConversationPage } from "./types";

const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const pages: Record<string, ConversationPage> = {
  e: { ok: true, items: [text("c"), text("d")], more: true },
  c: { ok: true, items: [text("a"), text("b")], more: true },
  a: { ok: true, items: [], more: false },
};

it("goes back a page at a time until the entry is in, and hands them over as one", async () => {
  const load = vi.fn(async (before: string) => pages[before]);
  const page = await loadBackTo((item) => item.id === "b", "e", load);
  expect(page!.items.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
  expect(page!.more).toBe(true);
  expect(load.mock.calls).toEqual([["e"], ["c"]]);
});

it("stops once nobody waits for it", async () => {
  const load = vi.fn(async (before: string) => pages[before]);
  expect(await loadBackTo((item) => item.id === "b", "e", load, () => load.mock.calls.length < 1)).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
});

it("stops at the start of a conversation that doesn't hold it", async () => {
  const page = await loadBackTo((item) => item.id === "gone", "e", async (before) => pages[before]);
  expect(page!.items).toHaveLength(4);
  expect(page!.more).toBe(false);
});

it("goes back to the nearest entry that says the words, whatever their case", async () => {
  const load = vi.fn(async (before: string) => pages[before]);
  const page = await loadBackTo(saysWords("D"), "e", load);
  expect(page!.items.map((item) => item.id)).toEqual(["c", "d"]);
});

it("knows words as they read, through code and bold, and on a step's row", () => {
  const says = (words: string, item: Partial<ConversationItem>) => saysWords(words)({ id: "i", ...item } as ConversationItem);
  const reply = { kind: "text", text: "Send the `Authorization` header\nwith **every** call" } as const;
  expect(says("the authorization header with every", reply)).toBe(true);
  expect(says("`Authorization`", reply)).toBe(true);
  expect(says("no such words", reply)).toBe(false);
  const step = { kind: "tool", what: "edit", verb: "Edited", subject: "changelog.mdx", state: "done" } as const;
  expect(says("edited changelog", step)).toBe(true);
  expect(says("check the links", { ...step, todos: [{ text: "Check the links", state: "done" }] })).toBe(true);
});
