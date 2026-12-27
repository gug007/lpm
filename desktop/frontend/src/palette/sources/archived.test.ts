import { expect, it, vi } from "vitest";
import type { ArchivedProject } from "../../projectArchive";
import { flatRows, searchPalette } from "../search";
import type { PaletteItem } from "../types";
import { archivedItems } from "./archived";

const NOW = new Date(2026, 11, 27, 15).getTime();
const project = (name: string, over: Partial<ArchivedProject> = {}): ArchivedProject => ({
  name,
  label: name,
  root: `/code/${name}`,
  isRemote: false,
  archivedAt: NOW - 3_600_000,
  copies: 0,
  automations: 0,
  machine: "",
  ...over,
});
const acts = { open: vi.fn(), unarchive: vi.fn() };
const listed = (name: string): PaletteItem => ({
  id: `project:${name}`,
  kind: "project",
  title: name,
  open: { label: "Open", run: () => {} },
});
const ids = (items: PaletteItem[], query: string, scope: "all" | "projects" = "all") =>
  flatRows(searchPalette(items, query, scope)).map((r) => r.item.id);

it("lists archived projects after the sidebar's, and only once you type", () => {
  const items = [...archivedItems({ "": [project("mobile")] }, NOW, acts), listed("the-mobile-site"), listed("web")];
  expect(ids(items, "mobile")).toEqual(["project:the-mobile-site", "archived:mobile"]);
  expect(ids(items, "archived")).toEqual(["archived:mobile"]);
  expect(ids(items, "")).toEqual([]);
  expect(ids(items, "", "projects")).toEqual(["project:the-mobile-site", "project:web"]);
});

it("places their group by how well they match", () => {
  const tab: PaletteItem = { ...listed("fix the mobile menu"), id: "tab:1", kind: "tab" };
  expect(ids([tab, ...archivedItems({ "": [project("mobile")] }, NOW, acts)], "mobile")).toEqual([
    "archived:mobile",
    "tab:1",
  ]);
});

it("says when, and where when it is another computer's", () => {
  vi.useFakeTimers({ now: NOW });
  const rows = archivedItems(
    {
      "": [project("a"), project("b", { archivedAt: NOW - 3 * 86_400_000 }), project("c", { archivedAt: 0 })],
      aaaaaaaa: [project("peer-aaaaaaaa-d", { label: "d", machine: "aaaaaaaa" })],
    },
    NOW,
    acts,
    { aaaaaaaa: "Mac Studio" },
  );
  vi.useRealTimers();
  expect(rows.map((r) => `${r.title}: ${r.detail}`)).toEqual([
    "a: Archived today",
    "b: Archived 3d ago",
    "c: Archived",
    "d: Archived today on Mac Studio",
  ]);
});

it("opens without unarchiving, and unarchives with the other key", () => {
  const [row] = archivedItems({ "": [project("api", { label: "API" })] }, NOW, acts);
  row.open.run();
  expect(acts.open).toHaveBeenCalledWith("api");
  expect(acts.unarchive).not.toHaveBeenCalled();
  expect(row.alt?.label).toBe("Unarchive");
  row.alt?.run();
  expect(acts.unarchive).toHaveBeenCalledWith("api", "API");
});
