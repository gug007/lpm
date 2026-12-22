// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const notes = vi.hoisted(() => ({
  list: vi.fn(),
  search: vi.fn(),
  rename: vi.fn(),
  pin: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({
  NotesListChats: notes.list,
  NotesSearch: notes.search,
  NotesRenameChat: notes.rename,
  NotesSetChatPinned: notes.pin,
  NotesListMessages: () => Promise.resolve([]),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../fileDrop", () => ({ registerFileDropHandler: () => () => {} }));
vi.mock("./ChatList", () => ({
  ChatList: ({
    chats,
    onSearch,
    onRename,
    onPin,
  }: {
    chats: { id: string }[];
    onSearch: () => void;
    onRename: (id: string, title: string) => void;
    onPin: (id: string, pinned: boolean) => void;
  }) => (
    <>
      <output>{chats.map((c) => c.id).join(",")}</output>
      <button onClick={onSearch}>search</button>
      <button onClick={() => onRename("a", "Ops")}>rename</button>
      <button onClick={() => onPin("b", true)}>pin</button>
    </>
  ),
}));

import { NotesView } from "./NotesView";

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
  client.clear();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const settle = (ms = 300) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

async function open() {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <NotesView projectName="web" visible back={{ label: "web", onClick: () => {} } as never} />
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

it("says why notes that can't be opened are missing", async () => {
  notes.list.mockRejectedValue("Your notes are locked and their key is missing.");
  await open();
  expect(host.textContent).toContain("Can't open your notes");
  expect(host.textContent).toContain("their key is missing");
  expect(host.textContent).not.toContain("Knowledge you can't commit");
});
