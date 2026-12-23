// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const notes = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  search: vi.fn(),
  rename: vi.fn(),
  pin: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({
  NotesListChats: notes.list,
  NotesCreateChat: notes.create,
  NotesSearch: notes.search,
  NotesRenameChat: notes.rename,
  NotesSetChatPinned: notes.pin,
  NotesListMessages: () => Promise.resolve([]),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../fileDrop", () => ({ registerFileDropHandler: () => () => {}, pointInBox: () => false }));
vi.mock("./ChatList", () => ({
  ChatList: ({
    chats,
    activeId,
    onSearch,
    onRename,
    onPin,
  }: {
    chats: { id: string }[];
    activeId: string | null;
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
    </>
  ),
}));

import { NotesView, activeChatStorageKey } from "./NotesView";

const hit = (snippet: string) => ({ id: snippet, chatId: "a", chatTitle: "General", snippet, ts: "2026-12-21T10:00:00Z" });

let host: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  notes.list.mockResolvedValue([
    { id: "a", title: "General", createdAt: "", updatedAt: "" },
    { id: "b", title: "Other", createdAt: "", updatedAt: "" },
  ]);
  notes.rename.mockResolvedValue(undefined);
  notes.pin.mockResolvedValue(undefined);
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
        <NotesView projectName="web" visible />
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
  expect(notes.pin).toHaveBeenCalledWith("web", "b", true);
  expect(host.querySelector("output")?.textContent).toBe("b,a");
});

it("comes back to the chat it was on when its tab is mounted again", async () => {
  window.localStorage.setItem(activeChatStorageKey("web"), "b");
  await open();
  expect(host.querySelector("samp")?.textContent).toBe("b");
  act(() => root.unmount());
  root = createRoot(host);
  await open();
  expect(host.querySelector("samp")?.textContent).toBe("b");
});

it("opens the first chat when the one it was on is gone", async () => {
  window.localStorage.setItem(activeChatStorageKey("web"), "deleted-elsewhere");
  await open();
  expect(host.querySelector("samp")?.textContent).toBe("a");
});

it("makes a project's first chat once when two of its Notes tabs open together", async () => {
  notes.list.mockResolvedValue([]);
  notes.create.mockResolvedValue({ id: "g", title: "General", createdAt: 0, updatedAt: 0, pinned: false });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <NotesView projectName="web" visible />
        <NotesView projectName="web" visible />
      </QueryClientProvider>,
    ),
  );
  await settle();
  expect(notes.create).toHaveBeenCalledTimes(1);
  expect(notes.create).toHaveBeenCalledWith("web", "General");
});

it("says why notes that can't be opened are missing", async () => {
  notes.list.mockRejectedValue("Your notes are locked and their key is missing.");
  await open();
  expect(host.textContent).toContain("Can't open your notes");
  expect(host.textContent).toContain("their key is missing");
  expect(host.textContent).not.toContain("Knowledge you can't commit");
});
