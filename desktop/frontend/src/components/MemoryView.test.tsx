// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { read, write, reveal, events } = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  reveal: vi.fn(),
  events: new Set<(project: string) => void>(),
}));
vi.mock("../../bridge/commands", () => ({
  ReadMemorySessions: read,
  DeleteMemorySession: vi.fn(),
  RenameMemorySession: vi.fn(),
  WriteMemorySession: write,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, heard: (project: string) => void) => {
    if (name === "memory-changed") events.add(heard);
    return () => events.delete(heard);
  },
}));
vi.mock("../revealTerminal", () => ({ revealTerminal: reveal }));
vi.mock("./MessageMarkdown", () => ({ MessageMarkdown: () => <article /> }));
vi.mock("./memory/ContinueSessionButton", () => ({ ContinueSessionButton: () => <button>Continue</button> }));

import { useAppStore } from "../store/app";
import { useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";
import type { MemorySession, ProjectInfo } from "../types";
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
  write.mockReset();
  reveal.mockReset();
  useTerminalTargets.setState({ byProject: {} });
  useAppStore.setState({ projects: [] });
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

const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!;
const click = (name: string) => act(async () => button(name).click());

it("shows what is next, and the line that matched while searching", async () => {
  const billing = session("billing", "Billing", "Change a plan.", "Upgrades work.");
  billing.content += "\n## Timeline\n\n### 2026-12-26 16:40 — codex\n- Next: downgrades\n";
  await open([billing, ...four.slice(1)]);
  expect(host.querySelector("li")!.textContent).toContain("Next: downgrades");
  expect(host.querySelectorAll("li")[1].textContent).not.toContain("Next:");
  type("upgrades");
  expect(host.querySelector("li")!.textContent).not.toContain("Next:");
  expect(host.querySelector("li")!.textContent).toContain("Upgrades work.");
});

const tab = (id: string, memory: string, over: Partial<TerminalTargetInfo> = {}): TerminalTargetInfo => ({
  id,
  label: `Tab ${id}`,
  emoji: "",
  historyKey: id,
  agent: "claude",
  memory,
  ...over,
});
const project = (name: string, over: Partial<ProjectInfo> = {}) =>
  ({ name, isRemote: false, statusEntries: [], ...over }) as unknown as ProjectInfo;

it("says which tab keeps a session, its copies' tabs included", async () => {
  useAppStore.setState({
    projects: [
      project("web", { statusEntries: [{ paneID: "t1", value: "Running" }] as ProjectInfo["statusEntries"] }),
      project("web-2", { parentName: "web" }),
      project("api"),
    ],
  });
  useTerminalTargets.setState({
    byProject: {
      web: [tab("t1", "billing"), tab("t2", "login", { ended: true })],
      "web-2": [tab("t3", "search", { agent: "codex" }), tab("t4", "billing")],
      api: [tab("t5", "emails")],
    },
  });
  await open(four);
  const [billing, login, search, emails] = [...host.querySelectorAll("li")].map((li) => li.textContent);
  expect(billing).toContain("2 agents are working on this now");
  expect(login).not.toContain("Go to tab");
  expect(search).toContain("Codex has this open in web-2");
  expect(emails).not.toContain("Go to tab");
  await click("Go to tab");
  expect(reveal).toHaveBeenCalledWith("web-2", "t3");
  await click("Show tabs");
  await act(async () => button("Tab t1").click());
  expect(reveal).toHaveBeenLastCalledWith("web", "t1");
});

const editor = () => host.querySelector("textarea")!;
function typeInto(value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(editor(), value);
    editor().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const billing = session("billing", "Billing", "Change a plan.", "Upgrades work.");
const theirs = `${billing.content}\n## Timeline\n\n### 2026-12-27 09:14 — claude\n- Learned: no proration\n`;
const agentSaves = async (content: string) => {
  read.mockResolvedValue({ dir: "/m/web", sessions: [{ ...billing, content }] });
  await act(async () => events.forEach((heard) => heard("web")));
};

async function edit(text: string) {
  await open([billing]);
  await act(async () => host.querySelector<HTMLButtonElement>("li button")!.click());
  await click("Edit");
  typeInto(text);
}

it("keeps your text when an agent saves first, and adds it to theirs", async () => {
  await edit(billing.content.replace("Change a plan.", "Change a plan in the app."));
  await agentSaves(theirs);
  expect(host.textContent).toContain("Claude saved to this session while you were editing.");
  expect(editor().value).toContain("Change a plan in the app.");
  expect(button("Save")).toBeUndefined();
  await click("Add my text");
  expect(write).toHaveBeenCalledWith("web", "billing", theirs.replace("Change a plan.", "Change a plan in the app."), theirs);
  expect(host.querySelector("textarea")).toBeNull();
});

it("shows the same after a refused save", async () => {
  await edit(`${billing.content}- Mine\n`);
  write.mockImplementationOnce(() => {
    read.mockResolvedValue({ dir: "/m/web", sessions: [{ ...billing, content: theirs }] });
    return Promise.reject("modified");
  });
  await click("Save");
  expect(editor().value).toContain("- Mine");
  await click("Drop my edit");
  expect(host.querySelector("textarea")).toBeNull();
  expect(write).toHaveBeenCalledTimes(1);
});

it("marks lines both changed and waits for a choice", async () => {
  await edit(billing.content.replace("Upgrades work.", "Mine."));
  await agentSaves(theirs.replace("Upgrades work.", "Theirs."));
  await click("Add my text");
  expect(write).not.toHaveBeenCalled();
  expect(editor().value).toContain("<<<<<<< Claude\nTheirs.");
  expect(button("Save").disabled).toBe(true);
  typeInto(theirs.replace("Upgrades work.", "Mine."));
  await click("Save");
  expect(write.mock.calls[0][2]).toContain("Mine.");
});

it("takes an agent's save into an edit that changed nothing yet", async () => {
  await edit(billing.content);
  await agentSaves(theirs);
  expect(editor().value).toBe(theirs);
  expect(button("Add my text")).toBeUndefined();
});

it("says why memory can't be read, instead of that there is none", async () => {
  read.mockRejectedValue("Can't open the folder");
  await act(async () => root.render(<MemoryView projectName="web" visible focused />));
  expect(host.textContent).toContain("Can't open the folder");
  expect(host.textContent).not.toContain("No memory yet");
  read.mockResolvedValue({ dir: "/m/web", sessions: [] });
  await click("Try again");
  expect(host.textContent).toContain("No memory yet");
});

it("offers no new session for an SSH project", async () => {
  useAppStore.setState({ projects: [project("web", { isRemote: true, sshHost: "build.example.com" })] });
  read.mockRejectedValue("Session memory isn't available for SSH projects.");
  await act(async () => root.render(<MemoryView projectName="web" visible focused />));
  expect(host.textContent).toContain("agents run on build.example.com");
  expect(host.querySelectorAll("button")).toHaveLength(0);
});
