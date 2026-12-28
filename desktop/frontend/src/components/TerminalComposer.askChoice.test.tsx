// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "../agentDialog";

const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null, write: vi.fn(async (..._args: unknown[]) => "sent" as const) }));
vi.mock("../agentDialogScreen", () => ({
  readAgentDialog: () => screen.dialog,
  useAgentDialog: (id: string | null) => (id ? screen.dialog : null),
  showAgentDialog: async () => true,
  sameForm: () => false,
  writeAgentDialog: screen.write,
}));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return Object.fromEntries(names.map((name) => [name, async () => null]));
});

import { createInputTab, loadComposerDraft, saveComposerDraft } from "../store/composerDrafts";
import { TerminalComposer } from "./TerminalComposer";

const answers = (amends: boolean) =>
  [
    { key: "1", label: "Yes", description: "", selected: true, typed: false, amends },
    { key: "2", label: "Yes, and don't ask again", description: "", selected: false, typed: false },
    { key: "3", label: "No", description: "", selected: false, typed: false, amends },
  ].map(({ amends: takes, ...option }) => (takes ? { ...option, amends: true } : option));
const command = (amends = true): AgentDialog => ({ question: "Do you want to proceed?", details: ["Bash command", "npm run build"], options: answers(amends) });

let host: HTMLDivElement;
let root: Root;
const submit = vi.fn(() => false);

const editor = () => host.querySelector<HTMLElement>("[contenteditable]")!;
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
const typed = () => {
  const draft = loadComposerDraft("t1", "t1");
  return draft?.tabs.find((t) => t.id === draft.activeTabId)?.text ?? "";
};
const press = (key: string) =>
  act(async () => {
    editor().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

async function open(text: string) {
  const tab = { ...createInputTab(), text };
  saveComposerDraft("t1", { tabs: [tab], activeTabId: tab.id, history: [] }, "t1");
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <TerminalComposer
          terminalId="t1"
          historyKey="t1"
          projectName="p"
          targetLabel="Claude"
          agent="Claude"
          shown
          focused
          terminals={[]}
          cwd="/"
          fontSize={13}
          canFork={false}
          onFork={vi.fn()}
          canForkCopy={false}
          onForkCopy={vi.fn()}
          onSubmit={submit}
          onFocusTerminal={vi.fn()}
          onDetachMemory={vi.fn()}
        />
      </QueryClientProvider>,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  screen.dialog = command();
  screen.write.mockClear();
  submit.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("asks whether a message goes with a yes or a no, and sends it so", async () => {
  await open("Keep the cache");
  await press("Enter");
  expect(submit).not.toHaveBeenCalled();
  expect(host.textContent).toContain("Claude waits for a yes or no · Your message goes with the answer");
  await act(async () => button("Send with No")!.click());
  await act(async () => {});
  expect(screen.write).toHaveBeenCalledWith("t1", screen.dialog, expect.objectContaining({ key: "3", amends: true, input: true }), "Keep the cache", false);
  expect(typed()).toBe("");
  expect(host.textContent).not.toContain("Claude waits for a yes or no");
});

it("goes with Esc or the cross, and leaves the text", async () => {
  await open("Keep the cache");
  await press("Enter");
  await press("Escape");
  expect(button("Send with Yes")).toBeUndefined();
  await press("Enter");
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Don\'t send it now"]')!.click());
  expect(button("Send with Yes")).toBeUndefined();
  expect(typed()).toBe("Keep the cache");
  expect(screen.write).not.toHaveBeenCalled();
});

it("tries to send as before where no answer takes a note", async () => {
  screen.dialog = command(false);
  await open("Keep the cache");
  await press("Enter");
  await act(async () => {});
  expect(submit).toHaveBeenCalledTimes(1);
  expect(button("Send with Yes")).toBeUndefined();
});

it("takes no command for a note", async () => {
  await open("/compact");
  await press("Enter");
  await act(async () => {});
  expect(button("Send with Yes")).toBeUndefined();
});
