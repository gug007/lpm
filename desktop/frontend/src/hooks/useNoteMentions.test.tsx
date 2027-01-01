// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("../../bridge/commands", () => ({ NotesMentions: read, NotesDeleteMessage: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));

import { useNoteMentions } from "./useNoteMentions";

let notes: ReturnType<typeof useNoteMentions>;
function Harness({ active }: { active: boolean }) {
  notes = useNoteMentions("web", active);
  return null;
}

let root: Root;
const note = (id: string, text: string) => ({ id, chatTitle: "General", ts: 1, text });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  read.mockReset();
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Harness active />));
});
afterEach(() => act(() => root.unmount()));

it("reads nothing before an @, then the newest notes", async () => {
  expect(read).not.toHaveBeenCalled();
  expect(notes.group).toBeNull();
  read.mockResolvedValue([note("1", "Billing steps")]);
  await act(() => notes.readFor(""));
  expect(read).toHaveBeenCalledWith("web", "", 20);
  expect(notes.group).toMatchObject({ kind: "note", label: "Notes", detail: "1 note ›" });
});

it("looks for the last words typed, one read at a time", async () => {
  const answers: ((found: unknown[]) => void)[] = [];
  read.mockImplementation(() => new Promise((done) => answers.push(done)));
  void notes.readFor("b");
  expect(read).not.toHaveBeenCalled();
  void notes.readFor("bi");
  void notes.readFor("bil");
  void notes.readFor("bill");
  expect(read.mock.calls.map((call) => call[1])).toEqual(["bi"]);
  await act(async () => answers[0]([]));
  expect(read.mock.calls.map((call) => call[1])).toEqual(["bi", "bill"]);
  await act(async () => answers[1]([note("9", "The billing release")]));
  expect(notes.find("bill").map((item) => item.label)).toEqual(["The billing release"]);
  expect(notes.find("b")).toEqual([]);
});

it("adds nothing when the notes can't be opened", async () => {
  read.mockRejectedValue(new Error("no key"));
  await act(() => notes.readFor(""));
  await act(() => notes.readFor("bill"));
  expect(notes.group).toBeNull();
  expect(notes.find("bill")).toEqual([]);
});
