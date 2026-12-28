// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseAgentDialog } from "../../agentDialog";

const term = vi.hoisted(() => ({ rows: [] as string[], at: 0, type: (_data: string) => {} }));
vi.mock("../InteractivePane", () => ({
  interactiveSessions: new Map([["t", { term: {} }]]),
  interactivePaneOutputAt: () => term.at,
}));
vi.mock("../terminal/screenDialog", () => ({ screenDialog: () => parseAgentDialog(term.rows, 80) }));
vi.mock("../terminal/unfoldDialog", () => ({ unfoldDialog: vi.fn(async () => false) }));
vi.mock("../../conversation/agentScreen", () => ({ screenRows: () => term.rows, screenCols: () => 80, isDelivering: () => false }));
vi.mock("../../terminal-io", () => ({ sendTerminalInput: async (_id: string, data: string) => term.type(data) }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn() }));

import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const DRAWS_MS = 180;
const LABELS = ["Delete them", "Archive them", "Keep them"];
const scope = { projectName: "storefront", session: { provider: "claude", sessionId: "s" } } as ConversationScope;
let root: Root;
let clock = Date.now();
let container: HTMLDivElement;

/** Claude's question: it takes a key at once, and draws what the key did a little later. */
class Claude {
  on = 0;
  ticked = new Set<number>();
  answer: string | null = null;
  constructor(
    readonly many = false,
    readonly wraps = true,
    public draws = true,
  ) {
    this.draw();
    term.type = (data) => this.take(data);
  }
  draw() {
    const box = (i: number) => (this.many ? `[${this.ticked.has(i) ? "✔" : " "}] ` : "");
    term.rows = [
      "─".repeat(80),
      " ☐ Old orders",
      "",
      "What should happen to the old orders?",
      "",
      ...LABELS.map((label, i) => `${i === this.on ? "❯" : " "} ${i + 1}. ${box(i)}${label}`),
      ...(this.many ? ["     Submit"] : []),
      "",
      "Enter to select · ↑/↓ to navigate · Esc to cancel",
    ];
    if (this.answer !== null) term.rows = ["", "> "];
    term.at += 1;
  }
  take(data: string) {
    const rows = LABELS.length + (this.many ? 1 : 0);
    for (const key of data.match(/\x1b\[[AB]|[\s\S]/g) ?? []) {
      if (key.startsWith("\x1b[")) {
        const to = this.on + (key === "\x1b[B" ? 1 : -1);
        this.on = this.wraps ? (to + rows) % rows : Math.max(0, Math.min(rows - 1, to));
      } else if (/\d/.test(key) && this.many) this.toggle(Number(key) - 1);
      else if (/\d/.test(key)) this.answer = LABELS[Number(key) - 1];
      else if (key === "\r") this.answer = LABELS[this.on];
    }
    if (this.draws) setTimeout(() => this.draw(), DRAWS_MS);
  }
  toggle(i: number) {
    if (!this.ticked.delete(i)) this.ticked.add(i);
  }
}

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function press(...keys: string[]) {
  for (const key of keys) {
    const card = container.querySelector("section")!;
    await act(async () => {
      card.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
    await wait(60);
  }
}
async function show(claude: Claude): Promise<Claude> {
  await act(async () =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAsk terminalId="t" agent="Claude" since={null} onShowTerminal={() => {}} />
      </ConversationScopeContext.Provider>,
    ),
  );
  return claude;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  clock += 60_000;
  vi.setSystemTime(clock);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("a card's keys, pressed faster than the screen draws", () => {
  it("answers with the row the arrows moved to, not the one last seen", async () => {
    const claude = await show(new Claude());
    await press("ArrowDown", "ArrowDown", "Enter");
    await wait(1_000);
    expect(claude.answer).toBe("Keep them");
  });

  it("follows the arrows past the end of the list", async () => {
    const claude = await show(new Claude());
    await press("ArrowUp", "Enter");
    await wait(1_000);
    expect(claude.answer).toBe("Keep them");
  });

  it("answers at the end of a list that doesn't start over", async () => {
    const claude = await show(new Claude(false, false));
    await press("ArrowUp", "Enter");
    await wait(2_000);
    expect(claude.answer).toBe("Delete them");
  });

  it("ticks each box the arrows stop at, in order", async () => {
    const claude = await show(new Claude(true));
    await press("ArrowDown", " ", "ArrowDown", " ");
    await wait(2_000);
    expect([...claude.ticked]).toEqual([1, 2]);
  });

  it("answers nothing when the screen never shows where the arrows went", async () => {
    const claude = await show(new Claude(false, true, false));
    await press("ArrowDown", "Enter");
    await wait(4_000);
    expect(claude.answer).toBeNull();
    expect(container.textContent).toContain("The question changed on screen. Look again.");
  });

  it("leaves Enter on a button to that button, whichever row is highlighted", async () => {
    const claude = await show(new Claude());
    const keep = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Keep them"))!;
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    await act(async () => void keep.dispatchEvent(enter));
    await wait(1_000);
    expect(enter.defaultPrevented).toBe(false);
    expect(claude.answer).toBeNull();
  });

  it("takes no key after the one that answers", async () => {
    const claude = await show(new Claude());
    await press("ArrowDown", "Enter");
    const card = container.querySelector("section");
    if (card) await press("ArrowDown");
    await wait(1_000);
    expect(claude.answer).toBe("Archive them");
    expect(claude.on).toBe(1);
  });
});
