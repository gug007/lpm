// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () => ({ AgentLimits: () => Promise.resolve({}) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { useAccountsStore } from "../store/accounts";
import { SidebarSelectionBar } from "./SidebarSelectionBar";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useAccountsStore.setState({ accounts: [] });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(label))!;

describe("SidebarSelectionBar", () => {
  const render = (props: Partial<Parameters<typeof SidebarSelectionBar>[0]> = {}) => {
    const handlers = { onRemove: vi.fn(), onArchive: vi.fn(), onDone: vi.fn(), onMenuOpenChange: vi.fn(), onMoveToGroup: vi.fn(), onPick: vi.fn() };
    act(() => {
      root.render(
        <SidebarSelectionBar
          count={2}
          width={260}
          folders={{
            groups: [{ id: "g1", name: "Clients", members: [] }],
            anyInGroup: false,
            onMoveToGroup: handlers.onMoveToGroup,
            onCreateGroupWith: vi.fn(),
          }}
          claude={{
            empty: false,
            items: {
              projectName: "",
              own: { kind: "main" },
              isCopy: false,
              onPick: handlers.onPick,
              onChooseList: vi.fn(),
              onManage: vi.fn(),
            },
          }}
          onArchive={handlers.onArchive}
          removeVerb="Remove"
          onRemove={handlers.onRemove}
          onDone={handlers.onDone}
          onMenuOpenChange={handlers.onMenuOpenChange}
          {...props}
        />,
      );
    });
    return handlers;
  };

  it("archives the selection, but not an empty one or one being copied", () => {
    const h = render();
    act(() => button("Archive 2…").click());
    expect(h.onArchive).toHaveBeenCalledOnce();
    render({ count: 0 });
    expect(button("Archive 0…").disabled).toBe(true);
    render({ onArchive: undefined });
    expect(button("Archive 2…").disabled).toBe(true);
  });

  it("says Delete once folders go too", () => {
    render({ removeVerb: "Delete" });
    expect(button("Delete 2…")).toBeTruthy();
    expect(button("Remove")).toBeUndefined();
  });

  it("lays out the selection's actions", () => {
    const h = render({ onSideBySide: vi.fn() });
    expect(container.textContent).toContain("2 selected");
    expect(button("Side by side").disabled).toBe(false);
    act(() => button("Remove 2…").click());
    expect(h.onRemove).toHaveBeenCalledOnce();
    act(() => button("Done").click());
    expect(h.onDone).toHaveBeenCalledOnce();
  });

  it("keeps Side by side off when the selection doesn't fit", () => {
    render();
    expect(button("Side by side").disabled).toBe(true);
  });

  it("moves the selection through the folder menu", () => {
    const h = render();
    act(() => button("To folder").click());
    expect(h.onMenuOpenChange).toHaveBeenLastCalledWith(true);
    act(() => button("Clients").click());
    expect(h.onMoveToGroup).toHaveBeenCalledWith("g1");
    expect(h.onMenuOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("has nothing to act on while empty", () => {
    render({ count: 0 });
    expect(button("Remove 0…").disabled).toBe(true);
    expect(button("To folder").disabled).toBe(true);
  });

  it("offers the Claude account once there is a second one", () => {
    render();
    expect(button("Claude account")).toBeUndefined();
    act(() => useAccountsStore.setState({ accounts: [{ id: "work", label: "Work" }] }));
    const h = render();
    act(() => button("Claude account").click());
    expect(h.onMenuOpenChange).toHaveBeenLastCalledWith(true);
    act(() => button("Work").click());
    expect(h.onPick).toHaveBeenCalledWith({ kind: "pin", id: "work" });
    expect(h.onMenuOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("swaps one menu for the other", () => {
    useAccountsStore.setState({ accounts: [{ id: "work", label: "Work" }] });
    render();
    act(() => button("To folder").click());
    act(() => button("Claude account").click());
    expect(button("Clients")).toBeUndefined();
    expect(button("Work")).toBeDefined();
  });
});
