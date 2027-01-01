// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const list = vi.hoisted(() => vi.fn());
vi.mock("../../../bridge/commands", () => ({ ListDirFiles: list }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { searchPalette } from "../search";
import type { PaletteItem } from "../types";
import { usePaletteFiles, type PaletteFiles } from "../usePaletteFiles";
import { fileGroup, withFiles } from "./files";

const shop = { name: "shop", label: "Shop" };
const acts = { open: vi.fn(), showAll: vi.fn() };
const dir = (path: string) => ({ path, isDir: true });
const file = (path: string) => ({ path, isDir: false });
const noop = { label: "Open", run: () => {} };

beforeEach(() => {
  vi.clearAllMocks();
  list.mockResolvedValue([
    dir("src/app/page.tsx-old"),
    file("src/app/dashboard/page.tsx"),
    file("src/app/page.tsx"),
    file("web.ts"),
    ...Array.from({ length: 7 }, (_, i) => file(`lib/rate-${i}.ts`)),
  ]);
});

async function typed(...queries: string[]): Promise<PaletteFiles> {
  let found!: PaletteFiles;
  function Probe({ query, on = true }: { query: string; on?: boolean }) {
    found = usePaletteFiles("/code/shop", query, on);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  for (const query of queries) await act(async () => root.render(<Probe query={query} />));
  act(() => root.unmount());
  return found;
}

const rowsFor = async (query: string) => fileGroup(await typed(query), shop, query, acts);

describe("the open project's files in the palette", () => {
  it("reads them once, when two letters are there", async () => {
    await typed("p");
    expect(list).not.toHaveBeenCalled();
    await typed("p", "pa", "p", "pag", "page");
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith("/code/shop");
  });

  it("names each file before its folder, leaving folders out", async () => {
    const group = (await rowsFor("page.tsx"))!;
    expect(group.title).toBe("Files in Shop");
    expect(group.total).toBeUndefined();
    expect(group.rows.map(({ item }) => [item.title, item.detail])).toEqual([
      ["page.tsx", "src/app"],
      ["page.tsx", "src/app/dashboard"],
    ]);
    expect(group.rows[0].ranges).toEqual([[0, 8]]);
    group.rows[0].item.open.run();
    expect(acts.open).toHaveBeenCalledWith("shop", "src/app/page.tsx", 0, 1);
  });

  it("opens at the line typed after the name", async () => {
    const [{ item }] = (await rowsFor("page.tsx:15"))!.rows;
    expect(item.status).toBe("Line 15");
    item.open.run();
    expect(acts.open).toHaveBeenCalledWith("shop", "src/app/page.tsx", 15, 1);
  });

  it("keeps five and hands the words to the Files filter for the rest", async () => {
    const group = (await rowsFor("rate"))!;
    expect(group.rows).toHaveLength(6);
    expect(group.total).toBe(7);
    const last = group.rows[5].item;
    expect([last.title, last.detail]).toEqual(["Show all 7", "in Files"]);
    last.open.run();
    expect(acts.showAll).toHaveBeenCalledWith("shop", "rate");
  });

  it("is no group when nothing matches", async () => {
    expect(await rowsFor("zzz")).toBeNull();
  });

  it("goes behind whatever matches as well, and before what matches less", async () => {
    const item = (kind: PaletteItem["kind"], title: string, over: Partial<PaletteItem> = {}): PaletteItem => ({
      id: title,
      kind,
      title,
      open: noop,
      ...over,
    });
    const items = [item("tab", "webhooks", { boost: -1 }), item("project", "website"), item("setting", "Sounds", { keywords: "my web" })];
    const groups = withFiles(searchPalette(items, "web", "all"), await rowsFor("web"));
    expect(groups.map((group) => group.kind)).toEqual(["project", "tab", "file", "setting"]);
  });
});
