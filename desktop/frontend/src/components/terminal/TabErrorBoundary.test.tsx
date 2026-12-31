// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ copy: vi.fn(async (_text: string) => {}), focusMain: vi.fn(async () => {}), surface: "main" }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  GetPlatform: async () => "macOS 15.6",
  GetVersion: async () => "0.7.96",
  SetClipboardText: bridge.copy,
  FocusMainWindow: bridge.focusMain,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../diagnostics", async (original) => ({
  ...(await original<typeof import("../../diagnostics")>()),
  reportError: vi.fn(),
  getDiagnosticSurface: () => bridge.surface,
}));

import { useAppStore } from "../../store/app";
import { useSupportChat } from "../../support/supportChatStore";
import { clearSupportDraft, editSupportDraft, useSupportDraft } from "../../support/supportDraft";
import { openSupportView } from "../../support/getHelp";
import { TabErrorBoundary } from "./TabErrorBoundary";

let host: HTMLDivElement;
let root: Root;
let broken = true;

function Tab() {
  if (broken) throw new Error("Cannot read /Users/sam/shop/a.ts");
  return <p>the tab</p>;
}

const show = (tab: { scope: "files" | "commands" | "todos" | "notes" | "pulls" | "automations" } | { scope: "app"; name: string }, focused = true) =>
  act(async () =>
    root.render(
      <TabErrorBoundary key={JSON.stringify(tab)} id="t1" focused={focused} {...tab}>
        <Tab />
      </TabErrorBoundary>,
    ),
  );
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!;
const press = (label: string) => act(async () => button(label).click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
  broken = true;
  bridge.surface = "main";
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  clearSupportDraft();
  useSupportChat.setState({ chat: null });
  useAppStore.setState({ supportOpen: false });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

describe("a tab that broke", () => {
  it("is named, whichever it was", async () => {
    for (const [tab, title] of [
      [{ scope: "files" }, "The Files tab stopped working"],
      [{ scope: "commands" }, "The Skills tab stopped working"],
      [{ scope: "todos" }, "The To-dos tab stopped working"],
      [{ scope: "notes" }, "The Notes tab stopped working"],
      [{ scope: "pulls" }, "The Pull requests tab stopped working"],
      [{ scope: "automations" }, "The Automations tab stopped working"],
      [{ scope: "app", name: "Disk" }, "The Disk app stopped working"],
    ] as const) {
      await show(tab);
      expect(host.querySelector("p")!.textContent).toBe(title);
    }
  });

  it("has Reload under Return, but only in the pane being used", async () => {
    await show({ scope: "notes" }, false);
    expect(document.activeElement).toBe(document.body);
    await show({ scope: "files" });
    expect(document.activeElement).toBe(button("Reload"));
    broken = false;
    await press("Reload");
    expect(host.textContent).toBe("the tab");
  });

  it("copies the recovery screen's report, without home folder names", async () => {
    await show({ scope: "files" });
    expect(host.querySelector("code")!.textContent).not.toContain("sam");
    await press("Copy error");
    const report = bridge.copy.mock.calls[0][0];
    expect(report).toContain("lpm diagnostics");
    expect(report).toContain("componentStack");
    expect(report).toContain("Cannot read ~/");
    expect(report).not.toContain("sam");
    expect(button("Copied")).toBeDefined();
  });

  it("opens Support with the error under what was written, not sent", async () => {
    editSupportDraft({ text: "It was fine yesterday", images: [], pending: false });
    await show({ scope: "files" });
    await press("Get help");
    const { text } = useSupportDraft.getState().value;
    expect(text).toMatch(/^It was fine yesterday\n\nThe Files tab stopped working: Cannot read ~\/\S*$/);
    expect(text).not.toContain("sam");
    expect(useAppStore.getState().supportOpen).toBe(true);
    expect(useSupportChat.getState().chat).toBeNull();
    await press("Get help");
    expect(useSupportDraft.getState().value.text).toBe(text);
  });

  it("asks the main window for Support from a detached one", async () => {
    bridge.surface = "detached";
    await show({ scope: "files" });
    await press("Get help");
    const [, view] = bridge.focusMain.mock.calls[0] as unknown as [undefined, string];
    expect(useAppStore.getState().supportOpen).toBe(false);
    expect(openSupportView("settings")).toBe(false);
    expect(openSupportView(view)).toBe(true);
    expect(useAppStore.getState().supportOpen).toBe(true);
    expect(useSupportDraft.getState().value.text).toMatch(/^The Files tab stopped working: /);
  });
});
