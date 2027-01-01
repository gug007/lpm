// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  search: vi.fn(),
  others: vi.fn(),
  rename: vi.fn(),
  pin: vi.fn(),
  add: vi.fn(),
  messages: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  removeChat: vi.fn(),
  copy: vi.fn(),
  todo: vi.fn(async () => true),
}));
vi.mock("../../todoKeep", () => ({ keepWordsAsTodo: calls.todo, todoNotSaved: vi.fn() }));
vi.mock("../../../bridge/commands", () => ({
  NotesListChats: calls.list,
  NotesCreateChat: calls.create,
  NotesSearch: calls.search,
  NotesSearchOthers: calls.others,
  NotesRenameChat: calls.rename,
  NotesSetChatPinned: calls.pin,
  NotesAddMessage: calls.add,
  NotesListMessages: calls.messages,
  NotesDeleteChat: calls.removeChat,
  NotesReadAttachment: calls.read,
  NotesSaveAttachment: calls.save,
  NotesListDrafts: () => Promise.resolve([]),
  NotesSaveDraftText: () => Promise.resolve(null),
  SetClipboardText: calls.copy,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("../../fileDrop", () => ({ registerFileDropHandler: () => () => {}, pointInBox: () => false }));
vi.mock("../MessageCodeLines", () => ({ MessageCodeLines: ({ code }: { code: string }) => <pre>{code}</pre> }));

import { isMac } from "../../platform";
import { useAppStore } from "../../store/app";
import type { ProjectInfo } from "../../types";
import { NotesView } from "../NotesView";

const chat = (id: string, title: string, updatedAt = 0) => ({ id, title, createdAt: 0, updatedAt, pinned: false });
const note = (id: string, text: string, extra = {}) => ({ id, chatId: "a", text, ts: 1, ...extra });

let host: HTMLDivElement;
let root: Root;
let client: QueryClient;
let width = 900;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  width = 900;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
  useAppStore.setState({ projects: [{ name: "web" }, { name: "web-2", parentName: "web" }, { name: "api", label: "The API" }] as ProjectInfo[] });
  calls.list.mockResolvedValue([chat("a", "General"), chat("b", "Billing release")]);
  calls.messages.mockResolvedValue([]);
  calls.search.mockResolvedValue([]);
  calls.others.mockResolvedValue([]);
  for (const call of [calls.rename, calls.pin, calls.removeChat]) call.mockResolvedValue(null);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const settle = (ms = 400) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function open(projectName = "web", visible = true) {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <NotesView projectName={projectName} visible={visible} focused />
      </QueryClientProvider>,
    ),
  );
  await settle();
}
const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent === label || b.getAttribute("aria-label") === label || b.title === label,
  );
const click = async (label: string) => {
  act(() => button(label)!.click());
  await settle();
};
const type = async (field: HTMLInputElement | HTMLTextAreaElement, text: string) => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
};
const press = async (target: Element, key: string, mods: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key, code: `Key${key.toUpperCase()}`, bubbles: true, cancelable: true, ...mods });
  act(() => void target.dispatchEvent(event));
  await settle();
};
const noteBox = () => host.querySelector<HTMLTextAreaElement>("textarea")!;
const searchField = () => host.querySelector<HTMLInputElement>('input[placeholder="Search notes"]');
const nameField = () => document.querySelector<HTMLInputElement>('input:not([placeholder]):not([type="file"])');
const FIND: KeyboardEventInit = isMac ? { metaKey: true } : { ctrlKey: true, shiftKey: true };

it("shows a copy its original's notes and says whose they are", async () => {
  await open("web-2");
  expect(calls.list).toHaveBeenCalledWith("web");
  expect(host.textContent).toContain("Shared with web");
  await type(noteBox(), "Needs STRIPE_MODE");
  calls.add.mockResolvedValue(note("n", "Needs STRIPE_MODE"));
  await click("Send note");
  expect(calls.add).toHaveBeenCalledWith("web", "a", "Needs STRIPE_MODE", []);

  await open("web");
  expect(host.textContent).not.toContain("Shared with");
  expect(host.textContent).toContain("Needs STRIPE_MODE");
});

it("saves a note as a to-do of the tab's own project, but not one of files alone", async () => {
  const files = [{ hash: "h", name: "a.txt", size: 1, mimeType: "text/plain" }];
  calls.messages.mockResolvedValue([note("n", "Split PlanCard"), note("f", "", { attachments: files })]);
  await open("web-2");
  const buttons = host.querySelectorAll<HTMLElement>("[aria-label='Save as to-do']");
  expect(buttons).toHaveLength(1);
  await act(async () => buttons[0].click());
  expect(calls.todo).toHaveBeenCalledWith("web-2", "Split PlanCard");
});

it("opens a new chat's name for typing, and goes on to the note box on Enter", async () => {
  calls.create.mockResolvedValue(chat("n", "New chat", 5));
  await open();
  await click("New chat");
  const field = nameField()!;
  expect(document.activeElement).toBe(field);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, "New chat".length]);
  await type(field, "Legal");
  await press(field, "Enter");
  expect(calls.rename).toHaveBeenCalledTimes(1);
  expect(calls.rename).toHaveBeenCalledWith("web", "n", "Legal");
  expect(document.activeElement).toBe(noteBox());
});

it("keeps New chat on Escape", async () => {
  calls.create.mockResolvedValue(chat("n", "New chat", 5));
  await open();
  await click("New chat");
  await type(nameField()!, "Leg");
  await press(nameField()!, "Escape");
  expect(nameField()).toBeNull();
  expect(calls.rename).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(noteBox());
});

it("reads the chats again once a first note has named one", async () => {
  calls.list.mockResolvedValue([chat("a", "New chat")]);
  await open();
  await type(noteBox(), "Ask legal");
  calls.add.mockResolvedValue(note("n", "Ask legal"));
  calls.list.mockResolvedValue([chat("a", "Ask legal")]);
  await click("Send note");
  expect(host.textContent).toContain("Ask legal");
  expect(calls.list).toHaveBeenCalledTimes(2);
});

it("names a chat made from the menu in the menu, in a pane with no room for the list", async () => {
  width = 500;
  calls.create.mockResolvedValue(chat("n", "New chat", 5));
  await open();
  await click("Switch chat");
  await click("New chat");
  expect(nameField()!.closest('[role="menu"]')).not.toBeNull();
  await type(nameField()!, "Legal");
  await press(nameField()!, "Enter");
  expect(calls.rename).toHaveBeenCalledWith("web", "n", "Legal");
  expect(document.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(noteBox());
});

it("renames, pins and deletes the open chat from the menu of a narrow pane", async () => {
  width = 500;
  await open();
  await click("Switch chat");
  expect(button("Show chat list")).toBeUndefined();
  await click("Pin to top");
  expect(calls.pin).toHaveBeenCalledWith("web", "a", true);
  await click("Switch chat");
  await click("Rename “General”…");
  await type(nameField()!, "Ops");
  await press(nameField()!, "Enter");
  expect(calls.rename).toHaveBeenCalledWith("web", "a", "Ops");
  await click("Switch chat");
  await click("Delete chat…");
  expect(calls.removeChat).not.toHaveBeenCalled();
  await click("Delete");
  expect(calls.removeChat).toHaveBeenCalledWith("web", "a");
  await click("Switch chat");
  expect(button("Delete chat…")).toBeUndefined();
});

it("keeps the list to a wide pane's menu", async () => {
  window.localStorage.setItem("notes:sidebarCollapsed", "1");
  await open();
  await click("Switch chat");
  expect(button("Show chat list")).toBeDefined();
  expect(button("Delete chat…")).toBeUndefined();
});

it("opens its own search on the Find shortcut and gives the note back on Escape", async () => {
  const terminalFind = vi.fn();
  window.addEventListener("keydown", terminalFind);
  await open();
  await type(noteBox(), "half a note");
  noteBox().focus();
  await press(noteBox(), "f", FIND);
  expect(terminalFind).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(searchField());
  await press(searchField()!, "Escape");
  window.removeEventListener("keydown", terminalFind);
  expect(searchField()).toBeNull();
  expect(document.activeElement).toBe(noteBox());
  expect(noteBox().value).toBe("half a note");
});

const hit = (id: string, snippet: string, extra = {}) => ({ id, chatId: "a", chatTitle: "General", ts: 1, snippet, ...extra });

it("lists what other projects have under this one's, and opens it there", async () => {
  calls.search.mockResolvedValue([hit("1", "", { files: [{ name: "staging.env", size: 412 }] })]);
  calls.others.mockResolvedValue([hit("2", "The staging login", { project: "api", chatId: "z" })]);
  const go = vi.spyOn(useAppStore.getState(), "openProjectDetailView").mockImplementation(() => {});
  await open();
  await press(host.querySelector("[data-notes-page]")!, "f", FIND);
  await type(searchField()!, "staging");
  await settle();
  const rows = [...host.querySelectorAll("li")].map((li) => li.textContent);
  expect(rows[0]).toContain("staging.env412 B");
  expect(rows[1]).toContain("The APIGeneral");
  expect(host.querySelector("mark")?.textContent).toBe("staging");
  expect(host.textContent).toContain("In other projects");
  act(() => host.querySelectorAll("li button")[1].dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(go).toHaveBeenCalledWith("api", "notes");

  calls.list.mockResolvedValue([chat("y", "General"), chat("z", "Access")]);
  calls.messages.mockResolvedValue([note("2", "The staging login", { chatId: "z" })]);
  await open("api");
  expect(calls.messages).toHaveBeenLastCalledWith("api", "z", 50, "");
  expect(host.querySelector('[data-msg-id="2"]')!.className).toContain("accent-amber");
});

const file = { hash: "h", name: "staging.env", size: 9, mimeType: "application/octet-stream" };

it("reads an attached text file in its note, and folds it as the tab is left", async () => {
  calls.messages.mockResolvedValue([note("1", "", { attachments: [file] })]);
  calls.read.mockResolvedValue(btoa("PORT=3000\n"));
  calls.copy.mockResolvedValue(null);
  await open();
  await click("Read staging.env");
  expect(host.querySelector("pre")!.textContent).toBe("PORT=3000");
  expect(calls.save).not.toHaveBeenCalled();
  await click("Copy");
  expect(calls.copy).toHaveBeenCalledWith("PORT=3000\n");
  await click("Save to folder…");
  expect(calls.save).toHaveBeenCalledWith("web", "h", "staging.env");
  await click("Hide");
  expect(host.querySelector("pre")).toBeNull();
  await click("Read staging.env");
  await open("web", false);
  expect(host.querySelector("pre")).toBeNull();
});

it("saves a file that holds no text", async () => {
  calls.messages.mockResolvedValue([note("1", "", { attachments: [{ ...file, name: "dump" }] })]);
  calls.read.mockResolvedValue(btoa("PK\x00\x01"));
  await open();
  await click("Read dump");
  expect(host.querySelector("pre")).toBeNull();
  expect(calls.save).toHaveBeenCalledWith("web", "h", "dump");
});
