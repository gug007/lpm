// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const forge = vi.hoisted(() => ({
  kind: "github",
  agents: true,
  options: {} as Record<string, unknown>,
  arm: vi.fn(),
}));
vi.mock("../AutoPRModal", () => ({
  AutoPRModal: ({ open, onOpened }: { open: boolean; onOpened: (opened: unknown) => void }) => (
    <div data-auto-pr={open}>
      <button onClick={() => onOpened({ url: "https://github.com/acme/api/pull/42", title: "Add retries" })}>opened</button>
    </div>
  ),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {}, BrowserOpenURL: () => {} }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ShipOptions: async () => forge.options,
}));
vi.mock("../../ciFix", async (original) => ({
  ...(await original<typeof import("../../ciFix")>()),
  fixTabs: () => [
    {
      key: "claude",
      label: "Claude",
      options: [{ id: "claude", label: "Claude", agent: "claude", action: { name: "claude" } }],
      primary: null,
    },
  ],
}));
vi.mock("../../shipArm", () => ({ armShip: forge.arm }));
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
  beforeEach(() => {
    localStorage.clear();
    forge.arm.mockClear();
    Object.assign(forge, {
      kind: "github",
      agents: true,
      options: { base: "main", methods: ["squash"] },
    });
  });
  afterEach(() => document.body.replaceChildren());

  const toggle = (name: string) => document.querySelector<HTMLButtonElement>(`[role=switch][aria-label="${name}"]`)!;
  const FIX = "Fix failing checks with Claude";
  const MERGE = "Merge when the checks pass";

  it("goes no further than the pull request unless asked to", async () => {
    const { root, button } = drop();
    await act(async () => {});
    expect(toggle(FIX).getAttribute("aria-checked")).toBe("false");
    expect(toggle(MERGE).getAttribute("aria-checked")).toBe("false");
    act(() => button("Commit & open PR")!.click());
    act(() => button("opened")!.click());
    expect(forge.arm).toHaveBeenCalledWith(project, expect.objectContaining({ number: 42 }), { fix: null, merge: null });
    act(() => root.unmount());
  });

  it("takes it to merged in one decision, and remembers the choice", async () => {
    const { root, show, button } = drop();
    await act(async () => {});
    act(() => toggle(FIX).click());
    act(() => toggle(MERGE).click());
    expect(document.body.textContent).toContain("Squash and merge into main");
    act(() => button("Ship it")!.click());
    act(() => button("opened")!.click());
    expect(forge.arm).toHaveBeenCalledWith(project, expect.objectContaining({ number: 42 }), {
      fix: expect.objectContaining({ id: "claude" }),
      merge: { method: "squash" },
    });
    show(false);
    show(true);
    await act(async () => {});
    expect(button("Ship it")).toBeDefined();
    act(() => root.unmount());
  });

  it("opens with the choice another card left", async () => {
    const { root, show } = drop();
    await act(async () => {});
    show(false);
    localStorage.setItem("lpm:board:ship:v1", JSON.stringify({ fix: true, merge: false }));
    show(true);
    await act(async () => {});
    expect(toggle(FIX).getAttribute("aria-checked")).toBe("true");
    expect(toggle(MERGE).getAttribute("aria-checked")).toBe("false");
    act(() => root.unmount());
  });

  it("says why it can't merge by itself, whatever was picked last time", async () => {
    localStorage.setItem("lpm:board:ship:v1", JSON.stringify({ fix: false, merge: true }));
    forge.options = { ...forge.options, noMerge: "Merging into main takes someone's review first." };
    const { root, button } = drop();
    expect(button("Ship it")!.disabled).toBe(true);
    await act(async () => {});
    expect(document.body.textContent).toContain("Merging into main takes someone's review first.");
    expect(toggle(MERGE).disabled).toBe(true);
    expect(toggle(MERGE).getAttribute("aria-checked")).toBe("false");
    expect(button("Commit & open PR")).toBeDefined();
    act(() => root.unmount());
  });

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
