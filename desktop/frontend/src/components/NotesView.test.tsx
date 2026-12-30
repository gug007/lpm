// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const notes = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  search: vi.fn(),
  others: vi.fn(),
  read: vi.fn(),
  rename: vi.fn(),
  pin: vi.fn(),
  add: vi.fn(),
  messages: vi.fn(),
  remove: vi.fn(),
  removeChat: vi.fn(),
  copy: vi.fn(),
}));

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }));
vi.mock("../notifications/toast", () => ({ toast }));

vi.mock("../../bridge/commands", () => ({
  NotesListChats: notes.list,
  NotesCreateChat: notes.create,
  NotesSearch: notes.search,
  NotesSearchOthers: notes.others,
  NotesRenameChat: notes.rename,
  NotesSetChatPinned: notes.pin,
  NotesAddMessage: notes.add,
  NotesListMessages: notes.messages,
  NotesDeleteMessage: notes.remove,
  NotesDeleteChat: notes.removeChat,
  NotesListDrafts: () => Promise.resolve([]),
  NotesSaveDraftText: () => Promise.resolve(null),
  NotesAddDraftFile: (_project: string, _chat: string, id: string, file: object) =>
    Promise.resolve({ ...file, id, hash: `hash-${id}` }),
  NotesRemoveDraftFiles: () => Promise.resolve(null),
  NotesReadAttachment: notes.read,
  SetClipboardText: notes.copy,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../fileDrop", () => ({ registerFileDropHandler: () => () => {}, pointInBox: () => false }));
vi.mock("./ChatList", () => ({
  ChatList: ({
    chats,
    activeId,
    drafts,
    onSearch,
    onRename,
    onPin,
    onSelect,
    onDelete,
  }: {
    chats: { id: string }[];
    activeId: string | null;
    drafts: readonly string[];
    onSelect: (id: string) => void;
    onDelete: (id: string) => void;
    onSearch: () => void;
    onRename: (id: string, title: string) => void;
    onPin: (id: string, pinned: boolean) => void;
  }) => (
    <>
      <output>{chats.map((c) => c.id).join(",")}</output>
      <samp>{activeId}</samp>
      <button onClick={onSearch}>search</button>
      <button onClick={() => onRename("a", "Ops")}>rename</button>
      <button onClick={() => onPin("b", true)}>pin</button>
      <em>{drafts.join(",")}</em>
      <button onClick={() => onSelect("a")}>open a</button>
      <button onClick={() => onSelect("b")}>open b</button>
      <button onClick={() => onDelete("b")}>delete b</button>
    </>
  ),
}));

import { NotesView } from "./NotesView";
import { activeChatStorageKey } from "./notes/activeChat";

const hit = (snippet: string) => ({ id: snippet, chatId: "a", chatTitle: "General", snippet, ts: "2026-12-21T10:00:00Z" });

let host: HTMLDivElement;
let root: Root;
let client: QueryClient;
// Drafts outlive the view, so each test writes in a project of its own.
let project = "";
let projects = 0;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  project = `web${++projects}`;
  notes.list.mockResolvedValue([
    { id: "a", title: "General", createdAt: "", updatedAt: "" },
    { id: "b", title: "Other", createdAt: "", updatedAt: "" },
  ]);
  notes.rename.mockResolvedValue(undefined);
  notes.pin.mockResolvedValue(undefined);
  notes.messages.mockResolvedValue([]);
  notes.remove.mockResolvedValue(null);
  notes.removeChat.mockResolvedValue(null);
  notes.copy.mockResolvedValue(null);
  notes.others.mockResolvedValue([]);
  notes.read.mockResolvedValue("eA==");
  client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.localStorage.clear();
  client.clear();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const settle = (ms = 300) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

async function open() {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <NotesView projectName={project} visible />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const click = async (label: string) => {
  const button = [...host.querySelectorAll("button")].find(
    (b) => b.textContent === label || b.getAttribute("aria-label") === label,
  );
  act(() => button!.click());
  await settle();
};

async function search(words: string) {
  await click("search");
  const field = host.querySelector<HTMLInputElement>('input[placeholder="Search notes"]')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, words);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle(); // the pause after typing
  await settle(); // the search itself
}

it("searches again for words it has just searched for", async () => {
  notes.search.mockResolvedValue([]);
  await open();
  await search("vault");
  expect(host.textContent).toContain("No notes match “vault”");
  await click("Close search");

  notes.search.mockResolvedValue([hit("The card is in the vault")]);
  await search("vault");
  expect(host.textContent).toContain("The card is in the vault");
});

it("refreshes open results when a chat beside them is renamed", async () => {
  notes.search.mockResolvedValue([hit("The card is in the vault")]);
  await open();
  await search("vault");
  notes.search.mockResolvedValue([{ ...hit("The card is in the vault"), chatTitle: "Ops" }]);
  await click("rename");
  expect(host.querySelector("li")?.textContent).toContain("Ops");
});

it("moves a pinned chat to the top of the list", async () => {
  await open();
  expect(host.querySelector("output")?.textContent).toBe("a,b");
  await click("pin");
  expect(notes.pin).toHaveBeenCalledWith(project, "b", true);
  expect(host.querySelector("output")?.textContent).toBe("b,a");
});

it("comes back to the chat it was on when its tab is mounted again", async () => {
  window.localStorage.setItem(activeChatStorageKey(project), "b");
  await open();
  expect(host.querySelector("samp")?.textContent).toBe("b");
  act(() => root.unmount());
  root = createRoot(host);
  await open();
  expect(host.querySelector("samp")?.textContent).toBe("b");
});

it("opens the first chat when the one it was on is gone", async () => {
  window.localStorage.setItem(activeChatStorageKey(project), "deleted-elsewhere");
  await open();
  expect(host.querySelector("samp")?.textContent).toBe("a");
});

it("makes a project's first chat once when two of its Notes tabs open together", async () => {
  notes.list.mockResolvedValue([]);
  notes.create.mockResolvedValue({ id: "g", title: "General", createdAt: 0, updatedAt: 0, pinned: false });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <NotesView projectName={project} visible />
        <NotesView projectName={project} visible />
      </QueryClientProvider>,
    ),
  );
  await settle();
  expect(notes.create).toHaveBeenCalledTimes(1);
  expect(notes.create).toHaveBeenCalledWith(project, "General");
});

it("says why notes that can't be opened are missing", async () => {
  notes.list.mockRejectedValue("Your notes are locked and their key is missing.");
  await open();
  expect(host.textContent).toContain("Can't open your notes");
  expect(host.textContent).toContain("their key is missing");
  expect(host.textContent).not.toContain("Knowledge you can't commit");
});

const composer = () => host.querySelector<HTMLTextAreaElement>('textarea[placeholder="Write a note…"]')!;

function type(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(composer(), text);
    composer().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function attach(name: string) {
  const picker = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(picker, "files", { configurable: true, value: [new File(["x"], name)] });
  act(() => void picker.dispatchEvent(new Event("change", { bubbles: true })));
  await settle();
}

const enter = (keyCode: number) =>
  act(() => {
    composer().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode, bubbles: true, cancelable: true }));
  });

it("keeps what was added while a note was on its way", async () => {
  let land = (_: unknown) => {};
  notes.add.mockReturnValue(new Promise((resolve) => (land = resolve)));
  await open();
  await attach("export.zip");
  type("The export");
  await click("Send note");
  await attach("logo.png");
  type("The export and the logo");
  await act(async () => land({ id: "m", chatId: "a", text: "The export", ts: 0, attachments: [] }));
  await settle();
  expect(notes.add.mock.calls[0][3]).toHaveLength(1);
  expect(host.querySelector('[aria-label="Remove export.zip"]')).toBeNull();
  expect(host.querySelector('[aria-label="Remove logo.png"]')).not.toBeNull();
  expect(composer().value).toBe("and the logo");
});

it("doesn't send a note on the Enter that picks a word in an input method", async () => {
  notes.add.mockResolvedValue({ id: "m", chatId: "a", text: "日本", ts: 0, attachments: [] });
  await open();
  type("日本");
  enter(229);
  await settle();
  expect(notes.add).not.toHaveBeenCalled();
  enter(13);
  await settle();
  expect(notes.add).toHaveBeenCalledTimes(1);
});

const drafts = () => host.querySelector("em")!.textContent;
const attached = () => [...host.querySelectorAll('[aria-label^="Remove "]')].map((b) => b.getAttribute("aria-label"));

it("keeps what is written in a chat there, with its files", async () => {
  await open();
  type("Client call at 4");
  await attach("invoice.pdf");
  await click("open b");
  expect(composer().value).toBe("");
  expect(attached()).toEqual([]);
  expect(drafts()).toBe("a");
  type("Something else");
  await click("open a");
  expect(composer().value).toBe("Client call at 4");
  expect(attached()).toEqual(["Remove invoice.pdf"]);
});

it("puts a file still being read in the chat it was picked in", async () => {
  let read = (_: ArrayBuffer) => {};
  const slow = new File(["x"], "video.mov");
  slow.arrayBuffer = () => new Promise((resolve) => (read = resolve));
  await open();
  const picker = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(picker, "files", { configurable: true, value: [slow] });
  act(() => void picker.dispatchEvent(new Event("change", { bubbles: true })));
  await click("open b");
  await act(async () => read(new ArrayBuffer(1)));
  expect(attached()).toEqual([]);
  expect(drafts()).toBe("a");
  await click("open a");
  expect(attached()).toEqual(["Remove video.mov"]);
});

it("clears the draft of a note that lands after its tab was closed", async () => {
  let land = (_: unknown) => {};
  notes.add.mockReturnValue(new Promise((resolve) => (land = resolve)));
  await open();
  type("hello");
  await click("Send note");
  act(() => root.unmount());
  await act(async () => land({ id: "m", chatId: "a", text: "hello", ts: 0 }));
  root = createRoot(host);
  await open();
  expect(composer().value).toBe("");
});

it("drops the draft of a chat that is deleted", async () => {
  window.localStorage.setItem("notes:sidebarCollapsed", "0");
  await open();
  await click("open b");
  type("gone with it");
  await click("open a");
  expect(drafts()).toBe("b");
  await click("delete b");
  expect(drafts()).toBe("");
});

const note = (id: string, extra = {}) => ({ id, chatId: "a", text: `note **${id}**`, ts: Date.now(), ...extra });
const shown = () => [...host.querySelectorAll("[data-msg-id]")].map((r) => r.getAttribute("data-msg-id"));

it("hides a deleted note through a refresh and puts it back in its place on Undo", async () => {
  notes.messages.mockResolvedValue([note("n3"), note("n2"), note("n1")]);
  await open();
  const row = host.querySelector('[data-msg-id="n2"]')!;
  act(() => row.querySelector<HTMLButtonElement>('[aria-label="Delete note"]')!.click());
  expect(shown()).toEqual(["n1", "n3"]);
  await act(async () => void (await client.invalidateQueries()));
  await settle();
  expect(shown()).toEqual(["n1", "n3"]);
  const { onClose, action } = toast.mock.calls.at(-1)![1];
  act(() => {
    onClose();
    action.onClick();
  });
  await settle();
  expect(shown()).toEqual(["n1", "n2", "n3"]);
  expect(notes.remove).not.toHaveBeenCalled();
});

it("copies a note as it was written, and offers no Copy on one with files alone", async () => {
  notes.messages.mockResolvedValue([
    note("n2", { text: "", attachments: [{ hash: "h", name: "a.pdf", mimeType: "application/pdf", size: 1 }] }),
    note("n1"),
  ]);
  await open();
  expect(host.querySelector('[data-msg-id="n2"] [aria-label="Copy note"]')).toBeNull();
  const copy = host.querySelector<HTMLButtonElement>('[data-msg-id="n1"] [aria-label="Copy note"]')!;
  await act(async () => copy.click());
  expect(notes.copy).toHaveBeenCalledWith("note **n1**");
  expect(copy.getAttribute("aria-label")).toBe("Copied");
  await settle(1600);
  expect(copy.getAttribute("aria-label")).toBe("Copy note");
});
