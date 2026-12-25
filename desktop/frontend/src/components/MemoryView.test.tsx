// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../../bridge/commands", () => ({
  ReadMemorySessions: read,
  DeleteMemorySession: vi.fn(),
  RenameMemorySession: vi.fn(),
  WriteMemorySession: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./MessageMarkdown", () => ({ MessageMarkdown: () => <article /> }));
vi.mock("./memory/ContinueSessionButton", () => ({ ContinueSessionButton: () => <button>Continue</button> }));

import type { MemorySession } from "../types";
import { MemoryView } from "./MemoryView";

const session = (name: string, title: string, goal: string, rest = ""): MemorySession => ({
  name,
  title,
  path: `/m/web/${name}.md`,
  updatedAt: 0,
  size: 0,
  content: `# ${title}\n\n## Goal\n${goal}\n\n## Current state\n${rest}\n`,
});
const four = [
  session("billing", "Billing with Stripe", "Retire the invoice job.", "The webhook is handled twice."),
  session("login", "Login loop", "Land on /login once."),
  session("search", "Search index", "Rebuild it at night."),
  session("emails", "Welcome emails", "Send them in order."),
];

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

async function open(sessions: MemorySession[]) {
  read.mockResolvedValue({ dir: "/m/web", sessions });
  await act(async () => root.render(<MemoryView projectName="web" visible focused />));
}

const field = () => host.querySelector<HTMLInputElement>('[aria-label="Search sessions"]');
const titles = () => [...host.querySelectorAll("li")].map((li) => li.querySelector("span.font-semibold")!.textContent);

function type(value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), value);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function escape(): boolean {
  const outside = vi.fn();
  document.addEventListener("keydown", outside);
  act(() => void field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  document.removeEventListener("keydown", outside);
  return outside.mock.calls.length > 0;
}

it("has a search field from four sessions on", async () => {
  await open(four.slice(0, 3));
  expect(field()).toBeNull();
  act(() => root.unmount());
  root = createRoot(host);
  await open(four);
  expect(field()!.placeholder).toBe("Search titles, goals and text");
});

it("finds by title, goal and text, and marks why", async () => {
  await open(four);
  type("invoice");
  expect(titles()).toEqual(["Billing with Stripe"]);
  expect(host.querySelector("mark")!.textContent).toBe("invoice");
  type("webhook");
  expect(titles()).toEqual(["Billing with Stripe"]);
  expect(host.textContent).toContain("The webhook is handled twice.");
});

it("says when nothing matches, and Escape clears the field before it does anything else", async () => {
  await open(four);
  type("kubernetes");
  expect(host.querySelector('[role="status"]')!.textContent).toBe("No session matches “kubernetes”.");
  expect(escape()).toBe(false);
  expect(field()!.value).toBe("");
  expect(titles()).toHaveLength(4);
  expect(escape()).toBe(true);
});

it("keeps the search while a session is open", async () => {
  await open(four);
  type("login");
  await act(async () => host.querySelector<HTMLButtonElement>("li button")!.click());
  expect(field()).toBeNull();
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="All sessions"]')!.click());
  expect(field()!.value).toBe("login");
  expect(titles()).toEqual(["Login loop"]);
});
