// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const git = vi.hoisted(() => ({ GitHistory: vi.fn(), GitHistorySearch: vi.fn() }));
vi.mock("../../../bridge/commands", () => git);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../hooks/useCommitCi", () => ({ useCommitCi: () => ({}) }));
vi.mock("../../commitCi", () => ({ commitCiMark: () => null }));
vi.mock("./useDiscardedCopies", () => ({ useDiscardedCopies: () => ({ copies: [], reload: () => {} }) }));
vi.mock("./HistoryCommitDetail", () => ({
  HistoryCommitDetail: ({ commit }: { commit: { subject: string } }) => <div id="detail">{commit.subject}</div>,
}));

import { Modal } from "../ui/Modal";
import { CommitHistoryBody } from "./CommitHistoryBody";

const commit = (hash: string, subject: string, parent = "") => ({
  hash,
  short: hash,
  subject,
  body: "",
  author: "Dana",
  email: "dana@example.com",
  time: 0,
  parents: parent ? 1 : 0,
  parentHashes: parent ? [parent] : [],
  refs: [],
  coAuthors: [],
  unpushed: false,
});

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

const field = () => document.querySelector<HTMLInputElement>('input[aria-label="Search commits"]')!;
const rows = () => [...document.querySelectorAll("span[title]")].map((el) => el.textContent);
const detail = () => document.querySelector("#detail")?.textContent;
const status = () => document.querySelector('[role="status"]')?.textContent;
const press = (key: string) =>
  act(async () => {
    field().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const answer = () => act(async () => void (await vi.advanceTimersByTimeAsync(300)));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  onClose.mockClear();
  git.GitHistory.mockResolvedValue({
    commits: [commit("aaaa", "Add login", "bbbb"), commit("bbbb", "Docs", "cccc"), commit("cccc", "Login page")],
    hasMore: true,
  });
  git.GitHistorySearch.mockResolvedValue({ commits: [commit("dddd", "Old login")], hasMore: false });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () =>
    root.render(
      <Modal open onClose={onClose}>
        <CommitHistoryBody projectPath="/p" branch="main" onClose={onClose} />
      </Modal>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

it("filters the loaded commits as you type, then adds what Git finds further back", async () => {
  await type("login");
  expect(rows()).toEqual(["Add login", "Login page"]);
  expect(document.body.textContent).not.toContain("Load older commits");
  await answer();
  expect(git.GitHistorySearch).toHaveBeenCalledWith("/p", "login");
  expect(rows()).toEqual(["Add login", "Login page", "Old login"]);
  expect(status()).toBe("3 commits");
});

it("moves through the results with the arrows, and keeps the one opened once the search is cleared", async () => {
  await type("login");
  await answer();
  await press("ArrowDown");
  expect(detail()).toBe("Login page");
  await press("ArrowDown");
  await press("ArrowDown");
  expect(detail()).toBe("Old login");
  await press("Escape");
  expect(onClose).not.toHaveBeenCalled();
  expect(field().value).toBe("");
  expect(rows()).toHaveLength(3);
  expect(detail()).toBe("Old login");
  await press("Escape");
  expect(onClose).toHaveBeenCalled();
});

it("says when nothing matches, and when the older commits couldn't be searched", async () => {
  git.GitHistorySearch.mockResolvedValueOnce({ commits: [], hasMore: false });
  await type("zebra");
  expect(document.body.textContent).toContain("Searching…");
  await answer();
  expect(document.body.textContent).toContain("No commits match “zebra”.");
  expect(status()).toBe("0 commits");
  git.GitHistorySearch.mockRejectedValueOnce("command git_history_search not found");
  await type("docs");
  await answer();
  expect(rows()).toEqual(["Docs"]);
  expect(document.body.textContent).toContain("Older commits couldn't be searched.");
});
