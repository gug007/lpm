// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ChatList } from "./ChatList";

const chats = [
  { id: "a", title: "Runbook", createdAt: 0, updatedAt: 0, pinned: true },
  { id: "b", title: "General", createdAt: 0, updatedAt: 0, pinned: false },
];

let host: HTMLDivElement;
let root: Root;
const onPin = vi.fn();
const onSelect = vi.fn();

function show(drafts: string[]) {
  act(() =>
    root.render(
      <ChatList
        chats={chats}
        activeId="a"
        drafts={drafts}
        sharedWith=""
        namingId={null}
        onNaming={() => {}}
        onNamed={() => {}}
        onSelect={onSelect}
        onCreate={() => {}}
        onSearch={() => {}}
        onRename={() => {}}
        onPin={onPin}
        onDelete={() => {}}
        onCollapse={() => {}}
        canDelete
      />,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  show([]);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

const row = (title: string) => [...host.querySelectorAll('[role="button"]')].find((r) => r.textContent?.includes(title))!;

it("marks only a pinned chat as pinned", () => {
  expect(row("Runbook").querySelector('[aria-label="Pinned"]')).not.toBeNull();
  expect(row("General").querySelector('[aria-label="Pinned"]')).toBeNull();
});

it("pins an unpinned chat and unpins a pinned one without opening it", () => {
  act(() => row("General").querySelector<HTMLButtonElement>('[aria-label="Pin chat to top"]')!.click());
  expect(onPin).toHaveBeenLastCalledWith("b", true);
  act(() => row("Runbook").querySelector<HTMLButtonElement>('[aria-label="Unpin chat"]')!.click());
  expect(onPin).toHaveBeenLastCalledWith("a", false);
  expect(onSelect).not.toHaveBeenCalled();
});

it("says Draft on a chat with a note started, but not on the one that is open", () => {
  expect(host.textContent).not.toContain("Draft");
  show(["a", "b"]);
  expect(row("General").textContent).toContain("Draft");
  expect(row("Runbook").textContent).not.toContain("Draft");
});
