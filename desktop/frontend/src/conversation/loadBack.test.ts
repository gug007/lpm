import { expect, it, vi } from "vitest";
import { loadBackTo } from "./loadBack";
import type { ConversationItem, ConversationPage } from "./types";

const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const pages: Record<string, ConversationPage> = {
  e: { ok: true, items: [text("c"), text("d")], more: true },
  c: { ok: true, items: [text("a"), text("b")], more: true },
  a: { ok: true, items: [], more: false },
};

it("goes back a page at a time until the entry is in, and hands them over as one", async () => {
  const load = vi.fn(async (before: string) => pages[before]);
  const page = await loadBackTo("b", "e", load);
  expect(page.items.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
  expect(page.more).toBe(true);
  expect(load.mock.calls).toEqual([["e"], ["c"]]);
});

it("stops at the start of a conversation that doesn't hold it", async () => {
  const page = await loadBackTo("gone", "e", async (before) => pages[before]);
  expect(page.items).toHaveLength(4);
  expect(page.more).toBe(false);
});
