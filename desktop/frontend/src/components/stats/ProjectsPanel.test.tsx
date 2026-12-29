// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { day } from "./statsFixtures";

vi.mock("../../store/app", () => ({
  useAppStore: (select: (s: unknown) => unknown) =>
    select({ projects: [{ name: "web", label: "Web App" }], selectProject: () => {} }),
}));

import { ProjectsPanel } from "./ProjectsPanel";

const days = [
  day("2026-10-13", [
    { project: "web", total: 100 },
    { project: "web-billing", total: 50 },
    { project: "api", total: 400 },
    { project: "Removed projects/tool", total: 900 },
    { project: "Removed projects/old", total: 10 },
  ]),
];

let host: HTMLDivElement;
let root: Root;
const onFocus = vi.fn();

const names = () => [...host.querySelectorAll(".group")].map((row) => row.firstElementChild!.textContent);
const button = (text: string, inside: ParentNode = host) =>
  [...inside.querySelectorAll("button")].find((b) => b.textContent === text)!;

function render(focused: string | null = null) {
  act(() =>
    root.render(
      <ProjectsPanel
        days={days}
        periodDays={days}
        fallback={[]}
        copies={{ "web-billing": "web" }}
        emptyLabel="today"
        focused={focused}
        onFocus={onFocus}
        localNames
      />,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("ProjectsPanel", () => {
  it("adds copies to their project and unfolds them under it", () => {
    render();
    expect(names()).toEqual(["api", "Web App+ 1 copy", "Removed projects 2"]);
    act(() => button("+ 1 copy").click());
    expect(names()).toEqual(["api", "Web App+ 1 copy", "web-billing", "Removed projects 2"]);
    act(() => button("+ 1 copy").click());
    expect(names()).toHaveLength(3);
  });

  it("keeps the removed projects last, however the list is sorted, and names them", () => {
    render();
    const row = [...host.querySelectorAll(".group")].at(-1)!;
    expect(row.querySelector("[title]")!.getAttribute("title")).toBe("old\ntool");
    act(() => button("Project").click());
    expect(names().at(-1)).toBe("Removed projects 2");
    act(() => button("Focus", row).click());
    expect(onFocus).toHaveBeenCalledWith("Removed projects");
  });
});
