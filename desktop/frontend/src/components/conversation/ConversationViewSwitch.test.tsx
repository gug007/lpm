// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "../../conversation/types";
import { useSettingsStore, type ChatView } from "../../store/settings";

const read = vi.hoisted(() => ({ items: [] as ConversationItem[], details: [] as string[] }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../highlight", () => ({ ensureLang: async () => false, tokenizeLines: async () => [], tokenStyle: () => undefined }));
vi.mock("../../agentDialogScreen", () => ({ readAgentDialog: () => null, useAgentDialog: () => null }));
vi.mock("../terminal/fileIndex", () => ({ loadFileIndex: async () => ({ byName: new Set() }) }));
vi.mock("./useStepParts", () => ({
  useStepParts: (item: { id: string }) => {
    read.details.push(item.id);
    return { parts: [{ style: "diff", text: "@@ -1 +1 @@\n-old\n+new line" }], error: null, rest: () => undefined };
  },
}));
vi.mock("../../conversation/useConversationFeed", () => ({
  useConversationFeed: () => ({
    list: { items: read.items, more: false, loaded: true },
    live: false,
    loadingEarlier: false,
    loadEarlier: () => {},
  }),
}));

import { fakeLayout } from "./fakeLayout";
import { ConversationViewSwitch } from "./ConversationViewSwitch";
import { TabConversation } from "./TabConversation";

const items: ConversationItem[] = [
  { id: "p", kind: "prompt", text: "Fix the upload" },
  { id: "r", kind: "tool", what: "read", verb: "Read", subject: "queue.ts", state: "done" },
  { id: "t", kind: "tool", what: "think", verb: "Thought for 9s", thinking: "The retry belongs inside sendChunk.", state: "done" },
  { id: "e", kind: "tool", what: "edit", verb: "Edited", subject: "client.ts", path: "client.ts", state: "done" },
  { id: "a", kind: "text", text: "It retries now." },
];

let host: HTMLDivElement;
let root: Root;
let unlay: () => void;
beforeAll(() => (unlay = fakeLayout({ viewport: 10_000, row: 40 })));
afterAll(() => unlay());

const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.firstChild?.textContent === label)!;
const fold = () => [...host.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")].find((b) => b.textContent?.startsWith("Worked"));
const said = () => host.querySelector("[data-rows]")?.textContent ?? "";
const pick = (chatView: ChatView) => act(async () => useSettingsStore.setState({ chatView }));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  read.items = items;
  read.details = [];
  useSettingsStore.setState({ chatView: undefined });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <>
        <ConversationViewSwitch />
        <TabConversation
          paneId="pane" terminalId="term" historyKey="tab" projectName="app" projectLabel="app" cwd="/app" sshRoot=""
          session={{ provider: "claude", sessionId: "s" }} launchCmd="claude --resume s" startCmd="claude --resume s" status={null} visible focused
          onReviewChanges={() => {}} label="Claude" canFork canForkCopy onFork={() => {}} onForkCopy={() => {}}
        />
      </>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useSettingsStore.setState({ chatView: undefined });
});

describe("the chat's view switch", () => {
  it("opens on Normal, the work folded on one line", () => {
    expect(button("Normal").getAttribute("aria-pressed")).toBe("true");
    expect(fold()?.getAttribute("aria-expanded")).toBe("false");
    expect(said()).not.toContain("client.ts");
    expect(read.details).toEqual([]);
  });

  it("saves the view picked", async () => {
    const update = vi.fn(async () => {});
    const was = useSettingsStore.getState().update;
    useSettingsStore.setState({ update });
    await act(async () => button("Focus").click());
    expect(update).toHaveBeenCalledExactlyOnceWith({ chatView: "focus", agentTabView: "conversation" });
    useSettingsStore.setState({ update: was });
  });

  it("leaves the prompt and the answer in Focus", async () => {
    await pick("focus");
    expect(said()).toContain("Fix the upload");
    expect(said()).toContain("It retries now.");
    expect(fold()).toBeUndefined();
  });

  it("opens every step, thought and edit in Detailed, until the reader shuts them", async () => {
    await pick("detailed");
    expect(fold()?.getAttribute("aria-expanded")).toBe("true");
    expect(said()).toContain("queue.ts");
    expect(said()).toContain("The retry belongs inside sendChunk.");
    expect(said()).toContain("new line");
    expect(new Set(read.details)).toEqual(new Set(["e"]));
    await act(async () => fold()!.click());
    expect(said()).not.toContain("queue.ts");
    await act(async () => fold()!.click());
    expect(said()).toContain("queue.ts");
  });

  it("draws every fold its own way again once another view is picked", async () => {
    await act(async () => fold()!.click());
    expect(said()).toContain("client.ts");
    await pick("detailed");
    await act(async () => fold()!.click());
    await pick("normal");
    expect(said()).not.toContain("client.ts");
    await pick("detailed");
    expect(said()).toContain("client.ts");
  });
});
