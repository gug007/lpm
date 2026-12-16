// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const forge = vi.hoisted(() => ({ kind: "github", agents: true }));
vi.mock("../AutoPRModal", () => ({ AutoPRModal: ({ open }: { open: boolean }) => <div data-auto-pr={open} /> }));
vi.mock("../CommitModal", () => ({ CommitModal: ({ open }: { open: boolean }) => <div data-commit={open} /> }));
vi.mock("../../hooks/useAIPicker", () => ({
  useAIPicker: () => ({ aiCLIs: { claude: forge.agents }, anyAvailable: forge.agents }),
  aiRunPick: () => null,
}));
vi.mock("../../hooks/useRowStatsPoller", () => ({ checkRowStats: vi.fn() }));
vi.mock("../../hooks/useSidebarRowLayout", () => ({ useRowFetchLayout: () => ({ changesSince: "commit" }) }));
vi.mock("../../gitForge", async (original) => ({
  ...(await original<typeof import("../../gitForge")>()),
  useGitHost: () => ({ kind: forge.kind }),
}));

import type { ProjectInfo } from "../../types";
import { BoardShip } from "./BoardShip";

const project = { name: "api", root: "/p/api" } as ProjectInfo;

function drop() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onClose = vi.fn();
  const show = (open: boolean) =>
    act(() => root.render(<BoardShip project={project} projectLabel="API" open={open} onClose={onClose} />));
  show(false);
  show(true);
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  const opened = (what: "auto-pr" | "commit") => host.querySelector(`[data-${what}=true]`) !== null;
  return { root, show, onClose, button, opened };
}

describe("BoardShip", () => {
  beforeEach(() => Object.assign(forge, { kind: "github", agents: true }));
  afterEach(() => document.body.replaceChildren());

  it("asks before it commits, pushes and opens a pull request", () => {
    const { root, button, opened } = drop();
    expect(document.body.textContent).toContain("The changes in API will be committed and pushed");
    expect(opened("auto-pr")).toBe(false);
    act(() => button("Commit & open PR")!.click());
    expect(opened("auto-pr")).toBe(true);
    expect(button("Cancel")).toBeUndefined();
    act(() => root.unmount());
  });

  it("does nothing when the drop was a mistake, and asks again the next time", () => {
    const { root, show, onClose, button, opened } = drop();
    act(() => button("Cancel")!.click());
    expect(onClose).toHaveBeenCalledOnce();
    expect(opened("auto-pr")).toBe(false);
    show(false);
    show(true);
    act(() => button("Commit & open PR")!.click());
    show(false);
    show(true);
    expect(opened("auto-pr")).toBe(false);
    expect(button("Commit & open PR")).toBeDefined();
    act(() => root.unmount());
  });

  it("calls it a merge request on GitLab", () => {
    forge.kind = "gitlab";
    const { root, button } = drop();
    expect(document.body.textContent).toContain("Open a merge request?");
    expect(button("Commit & open MR")).toBeDefined();
    act(() => root.unmount());
  });

  it("goes straight to the commit dialog with no agent to write the messages", () => {
    forge.agents = false;
    const { root, button, opened } = drop();
    expect(opened("commit")).toBe(true);
    expect(button("Commit & open PR")).toBeUndefined();
    act(() => root.unmount());
  });
});
