import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  settings: { savedLayouts: undefined as unknown },
  toast: vi.fn(),
}));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({ projects: [{ name: "web-copy", parentName: "web" }] }) } }));
vi.mock("../store/settings", () => ({
  useSettingsStore: {
    getState: () => ({ ...h.settings, update: (patch: object) => Object.assign(h.settings, patch) }),
  },
}));
vi.mock("../components/UndoCloseToast", () => ({ showUndoCloseToast: h.toast }));
vi.mock("../notifications/toast", () => ({ toast: { dismiss: vi.fn() } }));

import type { SavedLayout, SavedLayoutNode } from "../savedLayouts";
import { deleteLayout, replaceLayoutPanes, setDefaultLayout } from "./useSavedLayouts";

const leaf = (label: string): SavedLayoutNode => ({ kind: "leaf", tabs: [{ label }], activeTabIdx: 0 });
const layout = (id: string): SavedLayout => ({ id, name: id.toUpperCase(), root: leaf(id) });
const saved = () => (h.settings.savedLayouts as Record<string, unknown>).web;
const toastNow = () => h.toast.mock.calls.at(-1)![0] as { title: string; onUndo: () => void };

beforeEach(() => {
  h.settings.savedLayouts = { web: { layouts: [layout("a"), layout("b"), layout("c")], defaultId: "b" } };
  h.toast.mockClear();
});

it("undoes a delete: back in its place, and the default again", () => {
  const before = saved();
  deleteLayout("web-copy", layout("b"));
  expect(saved()).toEqual({ layouts: [layout("a"), layout("c")], defaultId: undefined });
  expect(toastNow().title).toBe("Deleted layout “B”");
  toastNow().onUndo();
  expect(saved()).toEqual(before);
});

it("brings back a project's only layout, and keeps a default chosen since", () => {
  h.settings.savedLayouts = { web: { layouts: [layout("a")] } };
  deleteLayout("web", layout("a"));
  expect(h.settings.savedLayouts).toBeUndefined();
  toastNow().onUndo();
  expect(saved()).toEqual({ layouts: [layout("a")], defaultId: undefined });

  h.settings.savedLayouts = { web: { layouts: [layout("a"), layout("b")], defaultId: "b" } };
  deleteLayout("web", layout("b"));
  setDefaultLayout("web", "a");
  toastNow().onUndo();
  expect(saved()).toEqual({ layouts: [layout("a"), layout("b")], defaultId: "a" });
});

it("undoes replacing a layout's panes", () => {
  const before = saved();
  replaceLayoutPanes("web", layout("c"), leaf("new"));
  expect(saved()).toMatchObject({ layouts: [{ id: "a" }, { id: "b" }, { id: "c", name: "C", root: leaf("new") }] });
  expect(toastNow().title).toBe("Replaced layout “C”");
  toastNow().onUndo();
  expect(saved()).toEqual(before);
});
