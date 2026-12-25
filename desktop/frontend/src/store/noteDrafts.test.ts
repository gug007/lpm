// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({
  list: vi.fn(),
  text: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({
  NotesListDrafts: saved.list,
  NotesSaveDraftText: saved.text,
  NotesAddDraftFile: saved.add,
  NotesRemoveDraftFiles: saved.remove,
}));

import {
  addNoteDraftFiles,
  dropNoteDraft,
  loadNoteDrafts,
  noteNotSent,
  noteSent,
  removeNoteDraftFile,
  setNoteDraftText,
  startSendingNote,
  useDraftChats,
  useNoteDraft,
  type DraftFile,
  type NoteDraft,
} from "./noteDrafts";

let n = 0;
let project = "";

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  project = `p${++n}`;
  saved.list.mockResolvedValue([]);
  saved.text.mockResolvedValue(null);
  saved.add.mockImplementation((_p: string, _c: string, id: string, file: object) =>
    Promise.resolve({ ...file, id, hash: `hash-${id}` }),
  );
  saved.remove.mockResolvedValue(null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

function read<T>(hook: () => T): T {
  let value: T;
  const root = createRoot(document.createElement("div"));
  act(() => root.render(createElement(() => ((value = hook()), null))));
  act(() => root.unmount());
  return value!;
}

const draft = (chat: string): NoteDraft => read(() => useNoteDraft(project, chat));
const names = (chat: string) => draft(chat).files.map((f) => f.name);
const settle = (ms = 600) => vi.advanceTimersByTimeAsync(ms);

const file = (id: string, size = 1): DraftFile => ({
  id,
  name: `${id}.png`,
  mimeType: "image/png",
  size,
  data: new Uint8Array([1]),
});

it("keeps the text and files of each chat apart", async () => {
  setNoteDraftText(project, "a", "for a");
  addNoteDraftFiles(project, "a", [file("shot")]);
  setNoteDraftText(project, "b", "for b");
  expect(draft("a").text).toBe("for a");
  expect(names("a")).toEqual(["shot.png"]);
  expect(draft("b").text).toBe("for b");
  expect(names("b")).toEqual([]);
  expect([...read(() => useDraftChats(project))].sort()).toEqual(["a", "b"]);
  expect(read(() => useDraftChats("another"))).toEqual([]);
});

it("doesn't call blank text a draft", () => {
  setNoteDraftText(project, "a", "  \n");
  expect(read(() => useDraftChats(project))).toEqual([]);
});

it("saves the text once typing pauses, not on every key", async () => {
  for (const text of ["h", "he", "hello"]) setNoteDraftText(project, "a", text);
  expect(saved.text).not.toHaveBeenCalled();
  await settle();
  expect(saved.text.mock.calls).toEqual([[project, "a", "hello"]]);
});

it("lets go of a file's bytes once the draft holds them", async () => {
  addNoteDraftFiles(project, "a", [file("shot")]);
  await settle();
  expect(draft("a").files[0]).toMatchObject({ hash: "hash-shot", data: undefined });
});

it("clears only what was sent, from that chat only", async () => {
  setNoteDraftText(project, "a", "The export");
  addNoteDraftFiles(project, "a", [file("export")]);
  setNoteDraftText(project, "b", "other");
  const sent = startSendingNote(project, "a")!;
  expect(startSendingNote(project, "a")).toBeNull();
  setNoteDraftText(project, "a", "The export and the logo");
  addNoteDraftFiles(project, "a", [file("logo")]);
  noteSent(project, "a", sent);
  expect(draft("a").text).toBe("and the logo");
  expect(names("a")).toEqual(["logo.png"]);
  expect(draft("b").text).toBe("other");
  await settle();
  expect(saved.text).toHaveBeenLastCalledWith(project, "b", "other");
  expect(saved.text).toHaveBeenCalledWith(project, "a", "and the logo");
  expect(saved.remove).toHaveBeenCalledWith(project, ["export"]);
});

it("keeps the draft of a note that couldn't be sent", () => {
  setNoteDraftText(project, "a", "hello");
  startSendingNote(project, "a");
  noteNotSent(project, "a");
  expect(draft("a").text).toBe("hello");
  expect(startSendingNote(project, "a")).not.toBeNull();
});

it("takes a removed file off the saved draft even while it was being saved", async () => {
  let land = (_: unknown) => {};
  saved.add.mockReturnValueOnce(new Promise((resolve) => (land = resolve)));
  addNoteDraftFiles(project, "a", [file("shot")]);
  await settle(0);
  removeNoteDraftFile(project, "a", "shot");
  await settle(0);
  expect(saved.remove).not.toHaveBeenCalled();
  land({ id: "shot", hash: "h" });
  await settle(0);
  expect(saved.remove).toHaveBeenCalledWith(project, ["shot"]);
  expect(names("a")).toEqual([]);
});

it("brings back the drafts saved before a restart", async () => {
  saved.list.mockResolvedValue([
    { chatId: "a", text: "half a thought", files: [{ id: "f", hash: "h", name: "shot.png", mimeType: "image/png", size: 3 }] },
  ]);
  await loadNoteDrafts(project);
  expect(draft("a").text).toBe("half a thought");
  expect(draft("a").files[0].hash).toBe("h");
});

it("doesn't take back what is typed while the saved drafts are read", async () => {
  let land = (_: unknown) => {};
  saved.list.mockReturnValue(new Promise((resolve) => (land = resolve)));
  const loading = loadNoteDrafts(project);
  setNoteDraftText(project, "a", "newer");
  await settle();
  land([{ chatId: "a", text: "older", files: [] }]);
  await loading;
  expect(draft("a").text).toBe("newer");
});

it("drops a draft another window has sent", async () => {
  setNoteDraftText(project, "a", "hello");
  await settle();
  await loadNoteDrafts(project);
  expect(draft("a").text).toBe("");
});

it("drops the draft of a deleted chat, and a file still being read for it", async () => {
  setNoteDraftText(project, "a", "hello");
  dropNoteDraft(project, "a");
  addNoteDraftFiles(project, "a", [file("late")]);
  await settle();
  expect(draft("a")).toEqual({ text: "", files: [] });
  expect(saved.text).not.toHaveBeenCalled();
  expect(saved.add).not.toHaveBeenCalled();
});

it("keeps drafts here for a computer whose lpm can't save them", async () => {
  project = `peer-0123abcd-${project}`;
  saved.list.mockRejectedValue("Command notes_list_drafts not found");
  await loadNoteDrafts(project);
  setNoteDraftText(project, "a", "hello");
  addNoteDraftFiles(project, "a", [file("shot")]);
  await settle();
  expect(saved.text).not.toHaveBeenCalled();
  expect(saved.add).not.toHaveBeenCalled();
  await loadNoteDrafts(project);
  expect(draft("a").text).toBe("hello");
  expect(names("a")).toEqual(["shot.png"]);
});

it("doesn't send a connected computer a file its link can't carry", async () => {
  project = `peer-0123abcd-${project}`;
  addNoteDraftFiles(project, "a", [file("video", 9 * 1024 * 1024), file("shot")]);
  await settle();
  expect(saved.add).toHaveBeenCalledTimes(1);
  expect(names("a")).toEqual(["video.png", "shot.png"]);
});
