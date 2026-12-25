// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }),
  remove: vi.fn((_project: string, _id: string): Promise<null> => Promise.resolve(null)),
}));

vi.mock("../../notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("../../../bridge/commands", () => ({ NotesDeleteMessage: mocks.remove }));

import { deleteNoteLater, forgetDeletedNotes, useDeletedNoteIds } from "./noteDeletes";

interface Shown {
  id: string;
  action: { label: string; onClick: () => void };
  onClose: () => void;
}

let host: HTMLDivElement;
let root: Root;
let hidden: string[] = [];
let n = 0;
let ids: string[] = [];

function Probe() {
  hidden = [...useDeletedNoteIds("web")];
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  ids = [`n${++n}`, `n${++n}`];
  host = document.createElement("div");
  root = createRoot(host);
  act(() => root.render(<Probe />));
});

afterEach(async () => {
  window.dispatchEvent(new Event("pagehide"));
  await flush();
  act(() => root.unmount());
  vi.clearAllMocks();
});

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const dropped = vi.fn(() => Promise.resolve());
const remove = (id: string, project = "web") => act(() => deleteNoteLater({ id, project, chatID: "a" }, dropped));
const shown = (id: string) => mocks.toast.mock.calls.map((c) => c[1] as Shown).find((o) => o.id === `note-deleted-${id}`)!;

const goes = async (id: string) => {
  act(() => shown(id).onClose());
  await flush();
};

// The card closes itself before it runs its button.
const undo = async (id: string) => {
  act(() => {
    shown(id).onClose();
    shown(id).action.onClick();
  });
  await flush();
};

it("hides the note at once and deletes it when its message goes", async () => {
  remove(ids[0]);
  expect(hidden).toEqual([ids[0]]);
  expect(mocks.toast).toHaveBeenCalledWith("Note deleted", expect.anything());
  await flush();
  expect(mocks.remove).not.toHaveBeenCalled();
  await goes(ids[0]);
  expect(mocks.remove).toHaveBeenCalledWith("web", ids[0]);
  expect(dropped).toHaveBeenCalledTimes(1);
  expect(hidden).toEqual([]);
});

it("undoes one of several without touching the others", async () => {
  ids.forEach((id) => remove(id));
  await undo(ids[0]);
  expect(hidden).toEqual([ids[1]]);
  expect(mocks.remove).not.toHaveBeenCalled();
  await goes(ids[1]);
  expect(mocks.remove.mock.calls).toEqual([["web", ids[1]]]);
});

it("brings the note back and says so when it couldn't be deleted", async () => {
  mocks.remove.mockRejectedValueOnce("database is locked");
  remove(ids[0]);
  await goes(ids[0]);
  expect(hidden).toEqual([]);
  expect(dropped).not.toHaveBeenCalled();
  expect(mocks.toast.error).toHaveBeenCalledWith(expect.stringContaining("database is locked"));
});

it("takes a note already deleted elsewhere as deleted", async () => {
  mocks.remove.mockRejectedValueOnce("sql: no rows in result set");
  remove(ids[0]);
  await goes(ids[0]);
  expect(dropped).toHaveBeenCalled();
  expect(mocks.toast.error).not.toHaveBeenCalled();
});

it("deletes at once when the window goes", async () => {
  remove(ids[0]);
  window.dispatchEvent(new Event("pagehide"));
  await flush();
  expect(mocks.remove).toHaveBeenCalledTimes(1);
  await goes(ids[0]);
  expect(mocks.remove).toHaveBeenCalledTimes(1);
});

it("leaves nothing to undo once the whole chat is deleted", async () => {
  remove(ids[0]);
  act(() => forgetDeletedNotes("web", "a"));
  expect(mocks.toast.dismiss).toHaveBeenCalledWith(`note-deleted-${ids[0]}`);
  await goes(ids[0]);
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(hidden).toEqual([]);
});

it("hides only the project's own notes", () => {
  remove(ids[0], "api");
  expect(hidden).toEqual([]);
});
