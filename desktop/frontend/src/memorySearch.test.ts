import { expect, it } from "vitest";
import { memoryMatches, memoryRows } from "./memorySearch";
import type { MemorySession } from "./types";

const session = (name: string, title: string, content: string): MemorySession => ({
  name,
  title,
  content,
  path: `/m/${name}.md`,
  updatedAt: 0,
  size: 0,
});

const billing = session(
  "billing-flow",
  "Billing flow with Stripe",
  "# Billing flow with Stripe\n\n## Goal\nRetire the old invoice job.\n\n## Current state\n- The **webhook** `charge.failed` is handled twice when a retry comes in before the first answer\n",
);
const login = session("login", "Fix the login loop", "# Fix the login loop\n\n## Goal\nLand on /login once.\n");
const all = [billing, login];

const names = (query: string) => memoryRows(all, query).map((r) => r.session.name);
const found = (query: string) => memoryRows(all, query)[0]?.found;

it("wants every word, in any order and place", () => {
  expect(memoryMatches("stripe billing", "Billing flow with Stripe")).toBe(true);
  expect(memoryMatches("billing login", "Billing flow", undefined)).toBe(false);
  expect(memoryMatches("  ", "anything")).toBe(true);
});

it("finds sessions by title, id, goal and text, in the order given", () => {
  expect(names("")).toEqual(["billing-flow", "login"]);
  expect(names("STRIPE")).toEqual(["billing-flow"]);
  expect(names("invoice")).toEqual(["billing-flow"]);
  expect(names("webhook")).toEqual(["billing-flow"]);
  expect(names("nothing like it")).toEqual([]);
});

it("shows where the words are only when the row doesn't already", () => {
  expect(found("stripe invoice")).toBe("");
  expect(found("webhook")).toMatch(/^The webhook charge\.failed is handled/);
  expect(found("billing-flow")).toBe("billing-flow");
});

it("starts a long line near the word", () => {
  const line = found("answer");
  expect(line).toMatch(/^…/);
  expect(line.indexOf("answer")).toBeLessThan(50);
});
