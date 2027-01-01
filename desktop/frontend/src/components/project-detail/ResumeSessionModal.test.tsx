// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ProjectInfo } from "../../types";

const listed = vi.hoisted(() => ({ sessions: [] as unknown[], hasMore: false, fails: false }));
const answers = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ListAgentSessions: vi.fn(async () => {
    if (listed.fails) throw new Error("no transcripts here");
    return { sessions: listed.sessions, hasMore: listed.hasMore };
  }),
  AgentLastAnswer: answers.read,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}), EventsEmit: vi.fn() }));
vi.mock("../../hooks/useCodexAccountsOf", () => ({ useCodexAccountsOf: () => undefined }));

import { useAppStore } from "../../store/app";
import { usePalette } from "../../store/palette";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import { ResumeSessionModal } from "./ResumeSessionModal";

const on = { hide: vi.fn(), close: vi.fn() };
let host: HTMLDivElement;
let root: Root;

const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent === label || b.getAttribute("aria-label") === label,
  );

async function show(projectName = "web") {
  await act(async () =>
    root.render(
      <ResumeSessionModal
        projectName={projectName}
        history={[]}
        openSessions={new Map()}
        hidden={new Set()}
        onResume={vi.fn()}
        onFocusTerminal={vi.fn()}
        onHide={on.hide}
        onRestoreHidden={vi.fn()}
        onClose={on.close}
      />,
    ),
  );
}

async function search(words: string) {
  const field = document.querySelector<HTMLInputElement>('input[aria-label="Search sessions"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, words);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(200);
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.clearAllMocks();
  Object.assign(listed, { sessions: [], hasMore: false, fails: false });
  usePalette.setState({ open: false, scope: "all", query: "" });
  useAppStore.setState({
    projects: [{ name: "web" }, { name: "server", isRemote: true }] as unknown as ProjectInfo[],
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

it("says what it searched, and takes the words inside the conversations", async () => {
  listed.hasMore = true;
  await show();
  await search("rate limit header ");
  expect(document.body.textContent).toContain(
    "No title, first prompt or branch here has “rate limit header” in it. It may still be in what was said.",
  );
  expect(button("Search further back")).toBeTruthy();
  act(() => button("Search what was said")!.click());
  expect(on.close).toHaveBeenCalled();
  expect(usePalette.getState()).toMatchObject({ open: true, scope: "chats", query: "rate limit header" });
});

it("offers that only where the conversations can be read", async () => {
  for (const name of ["server", GLOBAL_TERMINALS_KEY]) {
    await show(name);
    await search("rate limit");
    expect(document.body.textContent).toContain("has “rate limit” in it.");
    expect(button("Search what was said")).toBeUndefined();
    await search("");
  }
  listed.fails = true;
  await show("web");
  await search("rate limits");
  expect(button("Search what was said")).toBeUndefined();
});

it("hides a row by a button that says so, with nothing red about it", async () => {
  listed.sessions = [{ provider: "claude", sessionId: "a", title: "Fix the index", updatedAt: Date.now() }];
  await show();
  const hide = button("Hide Fix the index from this list")!;
  expect(hide.querySelector(".lucide-eye-off")).not.toBeNull();
  expect(hide.className).not.toContain("red");
  act(() => {
    hide.parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    vi.advanceTimersByTime(400);
  });
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Hide from this listThe conversation is kept");
  act(() => hide.click());
  expect(on.hide).toHaveBeenCalledWith(expect.objectContaining({ key: "claude:a" }));
});

it("says where the highlighted session stopped, reading one at a time", async () => {
  const at = Date.now();
  listed.sessions = ["a", "b", "c", "d"].map((id, i) => ({
    provider: id === "d" ? "gemini" : "claude",
    sessionId: id,
    title: `Session ${id}`,
    updatedAt: at - i * 1000,
  }));
  const reads = new Map<string, (text: string | null) => void>();
  answers.read.mockImplementation((_project, _provider, id) => new Promise((done) => reads.set(id, done)));
  await show();
  const strip = () => [...document.querySelectorAll("div")].find((d) => !d.children.length && d.textContent === "Last answer")?.parentElement;
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const press = (key: string) =>
    act(async () => {
      document.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });
  const answer = (id: string, text: string | null) => act(async () => reads.get(id)!(text));

  await wait(250);
  expect([...reads.keys()]).toEqual(["a"]);
  expect(strip()?.textContent).toBe("Last answer");
  await press("ArrowDown");
  await press("ArrowDown");
  await wait(250);
  expect([...reads.keys()]).toEqual(["a"]);
  await answer("a", "**Done.** The `cache` is in.");
  expect([...reads.keys()]).toEqual(["a", "c"]);
  await answer("c", null);
  expect(strip()?.textContent).toBe("Last answerNo answer yet");

  await press("Home");
  expect(strip()?.textContent).toBe("Last answerDone. The cache is in.");
  await press("End");
  await wait(250);
  expect(strip()?.textContent).toBe("Last answerIts answers can't be read here");
  expect(answers.read).toHaveBeenCalledTimes(2);
});
