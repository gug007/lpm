import { describe, expect, it, vi } from "vitest";
import type { ProjectInfo } from "../../types";
import { flatRows, searchPalette } from "../search";
import type { PaletteItem } from "../types";
import { newTerminalItems } from "./terminals";

const project = (name: string) => ({ name, root: `/work/${name}` }) as ProjectInfo;
const projects = [project("docs-site"), project("saas-app"), project("settings-api")];

const other = (id: string, title: string, kind: PaletteItem["kind"] = "setting"): PaletteItem => ({
  id,
  kind,
  title,
  open: { label: "Open", run: vi.fn() },
});
const others = [
  other("tab", "Terminal 1", "tab"),
  other("page", "Terminals", "command"),
  other("setting", "Terminal or chat"),
  other("prefs", "Settings", "command"),
  other("branch", "New branch", "git"),
  other("docs", "docs-site", "project"),
];

const openIn = vi.fn();
const items = (current: string | null = "saas-app") => [
  ...others,
  ...newTerminalItems({ projects, current, globalKey: "__global__" }, { openIn }),
];
const found = (query: string, current?: string | null) =>
  flatRows(searchPalette(items(current), query, "all")).map((row) =>
    row.item.icon === "add" ? `+ ${row.item.detail}` : row.item.title,
  );

describe("newTerminalItems", () => {
  it.each(["term", "terminal", "shell", "new"])("puts this project's and the Terminals page's first for %s", (query) => {
    expect(found(query).slice(0, 2)).toEqual(["+ saas-app", "+ Terminals"]);
  });

  it("offers one in another project once the query names it", () => {
    expect(found("docs terminal")[0]).toBe("+ docs-site");
    expect(found("terminal docs")[0]).toBe("+ docs-site");
    expect(found("terminal")).not.toContain("+ docs-site");
    expect(found("docs")).toEqual(["docs-site"]);
  });

  it("stays out of the way of a letter or two, and of an empty query", () => {
    expect(found("s")[0]).toBe("Settings");
    expect(found("")).toEqual([]);
    const actions = flatRows(searchPalette(items(), "", "actions")).map((row) => row.item.detail);
    expect(actions).not.toContain("docs-site");
  });

  it("only offers the Terminals page before any project was opened", () => {
    expect(found("shell", null)).toEqual(["+ Terminals"]);
  });

  it("opens it where the row says", () => {
    const rows = flatRows(searchPalette(items(), "term", "all"));
    rows[0].item.open.run();
    rows[1].item.open.run();
    expect(openIn.mock.calls).toEqual([["saas-app"], ["__global__"]]);
  });
});
