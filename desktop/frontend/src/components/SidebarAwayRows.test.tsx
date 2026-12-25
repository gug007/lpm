// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AwayProject } from "../peer/awayProjects";
import type { HostFolders } from "../peer/hostFolders";
import { awaySectionRows } from "./awayRows";
import type { MirrorRow } from "./peerSections";
import { SidebarAwayRows } from "./SidebarAwayRows";

const away = (name: string, over: Partial<AwayProject> = {}): AwayProject => ({
  name: `peer-aaaaaaaa-${name}`,
  root: `/@peer-aaaaaaaa/code/${name}`,
  label: name,
  ...over,
});
const LIST = [away("api"), away("web"), away("web-2", { parentName: "peer-aaaaaaaa-web" })];

let container: HTMLDivElement;
let root: Root;
const onSelect = vi.fn();
const onToggleDeck = vi.fn();
const onToggleFolder = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.clearAllMocks();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(over: { folders?: HostFolders; order?: string[]; folded?: string[]; strays?: MirrorRow[] } = {}) {
  act(() =>
    root.render(
      <SidebarAwayRows
        rows={awaySectionRows(LIST, over.order, new Set(over.folded), over.folders)}
        machine="Mac Studio"
        selected="peer-aaaaaaaa-api"
        strays={over.strays ?? []}
        renderStray={(stray) => <div data-stray>{stray.label}</div>}
        rowId={(name) => `row-${name}`}
        folderConnector={null}
        rowConnector={() => null}
        onSelect={onSelect}
        onToggleDeck={onToggleDeck}
        onToggleFolder={onToggleFolder}
      />,
    ),
  );
}

const rowNames = () => [...container.querySelectorAll<HTMLElement>("[id^=row-]")].map((el) => el.id.slice(18));

describe("the rows of a computer that is away", () => {
  it("open their project and say it isn't connected, with no state of their own", () => {
    render();
    expect(rowNames()).toEqual(["api", "web", "web-2"]);
    const web = document.getElementById("row-peer-aaaaaaaa-web")!;
    expect(web.title).toBe("web is on Mac Studio, which isn't connected");
    expect(web.textContent).toBe("web, not connected");
    expect(container.querySelector("[data-project-row]")).toBeNull();
    act(() => web.click());
    expect(onSelect).toHaveBeenCalledWith("peer-aaaaaaaa-web");
  });

  it("keep this computer's order for them", () => {
    render({ order: ["peer-aaaaaaaa-web", "peer-aaaaaaaa-api"] });
    expect(rowNames()).toEqual(["web", "web-2", "api"]);
  });

  it("fold their copies away", () => {
    render({ folded: ["peer-aaaaaaaa-web"] });
    expect(rowNames()).toEqual(["api", "web"]);
    act(() => container.querySelector<HTMLButtonElement>("[aria-expanded=false]")!.click());
    expect(onToggleDeck).toHaveBeenCalledWith("peer-aaaaaaaa-web");
  });

  it("stay in the folders they had there", () => {
    const folders: HostFolders = {
      order: ["group:g", "peer-aaaaaaaa-web"],
      groups: [{ id: "g", name: "Work", members: ["peer-aaaaaaaa-api"] }],
    };
    render({ folders });
    expect(rowNames()).toEqual(["api", "web", "web-2"]);
    expect(container.textContent).toContain("Work");
    render({ folders: { ...folders, groups: [{ ...folders.groups[0], collapsed: true }] } });
    expect(rowNames()).toEqual(["web", "web-2"]);
    act(() => container.querySelector<HTMLElement>("[aria-expanded=false]")!.click());
    expect(onToggleFolder).toHaveBeenCalledWith("g");
  });

  it("give their place to a copy synced here, which still runs", () => {
    const stray = { label: "web", follow: { sourceRoot: "/code/web" }, inPlace: true } as MirrorRow;
    render({ strays: [stray] });
    expect(rowNames()).toEqual(["api", "web-2"]);
    expect(container.querySelector("[data-stray]")?.textContent).toBe("web");
  });
});
