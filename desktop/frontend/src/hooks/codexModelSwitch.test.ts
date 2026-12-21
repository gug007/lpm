import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ keys: (_: string) => {} }));
const toasts = vi.hoisted(() => [] as string[]);
const picks = vi.hoisted(() => [] as unknown[]);

vi.mock("../terminal-io", () => ({
  sendTerminalInput: async (_id: string, keys: string) => sent.keys(keys),
}));
vi.mock("../notifications/toast", () => ({
  toast: { error: (message: string) => toasts.push(message) },
}));
vi.mock("../store/agentModelPicks", () => ({
  mergeAgentModelPick: (_id: string, pick: unknown) => picks.push(pick),
}));
vi.mock("../components/InteractivePane", () => ({
  hasInteractivePaneSession: () => true,
  isInteractivePaneSessionDead: () => false,
}));
vi.mock("../components/terminal/unfoldDialog", () => ({ unfoldDialog: async () => false }));

import { applyCodex } from "./codexModelSwitch";

const ROWS_SHOWN = 8;
const LEVELS = ["Low", "Medium", "High", "Extra high", "More reasoning…"];
const DEEPER = ["Max", "Ultra"];
const VALUES: Record<string, string> = { "Extra high": "xhigh" };

interface Page {
  title: string;
  names: string[];
  at: number;
  top: number;
}

// Codex's /model picker as each version draws it: the list wraps at its end and
// shows 8 rows, and 0.178 prints display names, numbers only 9 rows and has its
// own footer.
class FakeCodex {
  pages: Page[] = [];
  transcript: string[] = [];
  // How many banners the pane has room for.
  room = Infinity;
  statusLine = "";
  model = "";

  constructor(
    private models: string[],
    private current: string,
    private version: 177 | 178,
  ) {}

  open() {
    this.push("Select Model and Effort", this.models, this.models.indexOf(this.current));
  }

  push(title: string, names: string[], at: number) {
    this.pages.push({ title, names, at, top: Math.max(0, at - ROWS_SHOWN + 1) });
  }

  key(keys: string) {
    for (const key of keys.match(/\x1b\[[AB]|\x1b|\r/g) ?? []) {
      const page = this.pages[this.pages.length - 1];
      if (!page) throw new Error("typed into Codex's input");
      if (key === "\x1b") this.pages.pop();
      else if (key === "\r") this.accept(page);
      else {
        const count = page.names.length;
        page.at = (page.at + (key === "\x1b[B" ? 1 : count - 1)) % count;
        page.top = Math.min(page.top, page.at);
        page.top = Math.max(page.top, page.at - ROWS_SHOWN + 1);
      }
    }
  }

  accept(page: Page) {
    const name = page.names[page.at];
    if (this.pages.length === 1) {
      this.model = name;
      this.push(`Select Reasoning Level for ${name}`, LEVELS, 1);
    } else if (name === "More reasoning…") {
      this.push("Advanced Reasoning", DEEPER, 0);
    } else {
      const slug = this.model.toLowerCase().replace(" ", "-");
      const tail = this.version === 178 ? " for this session only" : "";
      const level = VALUES[name] ?? name.toLowerCase();
      this.transcript.push(`• Model changed to ${slug} ${level}${tail}`, "");
      if (this.statusLine) this.statusLine = `  ${this.model} ${level} · ~/x`;
      this.pages = [];
    }
  }

  screen = () => {
    const page = this.pages[this.pages.length - 1];
    const transcript = this.transcript.slice(-2 * this.room);
    if (!page) return [...transcript, "› Ask Codex to do anything", this.statusLine].join("\n");
    const rows = page.names.map((name, i) => {
      const cursor = i === page.at ? "›" : " ";
      const number = this.version === 178 && i >= 9 ? "    " : `${i + 1}. `;
      return `${cursor} ${number}${name}${name === this.current ? " (current)" : ""}   About it`;
    });
    const above = this.version === 178 && page.top > 0 ? "↑" : "";
    const below = this.version === 178 && page.top + ROWS_SHOWN < rows.length ? "↓" : "";
    const footer =
      this.version === 178
        ? "  enter default · s session · esc back"
        : "  Press enter to confirm or esc to go back";
    const shown = rows.slice(page.top, page.top + ROWS_SHOWN);
    return [...transcript, `  ${page.title}`, "", above, ...shown, below, footer].join("\n");
  };
}

const NEW_NAMES = [
  "GPT-6.3-Astra",
  "GPT-6.2-Astra",
  "GPT-6.2-Sol",
  "GPT-6.1 Terra",
  "GPT-6.1-Sol",
  "GPT-6-Astra",
  "GPT-6-Sol",
  "GPT-6-Luna",
  "GPT-5.6-Sol",
  "GPT-5.6-Terra",
  "GPT-5.6-Luna",
  "GPT-5.5",
];
const OLD_NAMES = ["gpt-6-astra", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.5"];

function pick(codex: FakeCodex, model: string, effort: string) {
  sent.keys = (keys) => codex.key(keys);
  return applyCodex({
    terminalId: "t",
    target: { model, effort },
    submit: () => {
      codex.open();
      return true;
    },
    screen: codex.screen,
  });
}

beforeEach(() => {
  toasts.length = 0;
  picks.length = 0;
});

describe("applyCodex", () => {
  it.each([
    ["up the list", "GPT-6.2-Sol", "gpt-6.3-astra", "high"],
    ["a name with a space in it", "GPT-6.2-Sol", "gpt-6.1-terra", "low"],
    ["a row below the ones shown", "GPT-6.2-Sol", "gpt-5.6-luna", "xhigh"],
    ["a row above the ones shown", "GPT-5.5", "gpt-6.2-astra", "medium"],
    ["a level on the second page", "GPT-6.3-Astra", "gpt-5.5", "ultra"],
  ])("switches Codex 0.178 to %s", async (_, current, model, effort) => {
    const codex = new FakeCodex(NEW_NAMES, current, 178);
    await pick(codex, model, effort);
    expect(toasts).toEqual([]);
    expect(picks).toEqual([{ model, effort }]);
    expect(codex.pages).toEqual([]);
  });

  it("changes only the level, on the model Codex runs", async () => {
    await pick(new FakeCodex(NEW_NAMES, "GPT-5.6-Terra", 178), "", "high");
    expect(toasts).toEqual([]);
    expect(picks).toEqual([{ model: "gpt-5.6-terra", effort: "high" }]);
  });

  it("confirms a switch whose banner pushes an older one off the screen", async () => {
    const codex = new FakeCodex(NEW_NAMES, "GPT-6.2-Sol", 178);
    codex.room = 1;
    await pick(codex, "gpt-5.5", "high");
    await pick(codex, "gpt-6-sol", "low");
    expect(toasts).toEqual([]);
    expect(picks).toHaveLength(2);
  });

  it("confirms by the status line when the new banner repeats the old one", async () => {
    const codex = new FakeCodex(NEW_NAMES, "GPT-6.2-Sol", 178);
    codex.room = 1;
    codex.statusLine = "  GPT-6.2-Sol low · ~/x";
    await pick(codex, "gpt-5.5", "high");
    await pick(codex, "gpt-5.5", "high");
    expect(toasts).toEqual([]);
    expect(picks).toHaveLength(2);
  });

  it("still walks the picker of an older Codex", async () => {
    await pick(new FakeCodex(OLD_NAMES, "gpt-5.6-sol", 177), "gpt-5.5", "max");
    expect(toasts).toEqual([]);
    expect(picks).toEqual([{ model: "gpt-5.5", effort: "max" }]);
  });

  it("closes the picker when it doesn't offer the model", async () => {
    const codex = new FakeCodex(NEW_NAMES, "GPT-6.2-Sol", 178);
    await pick(codex, "gpt-4.1", "high");
    expect(toasts).toEqual([expect.stringContaining("doesn't offer")]);
    expect(picks).toEqual([]);
    expect(codex.pages).toEqual([]);
  });

  it("types nothing into a picker that is already open", async () => {
    const codex = new FakeCodex(NEW_NAMES, "GPT-6.2-Sol", 178);
    codex.open();
    await pick(codex, "gpt-5.5", "high");
    expect(toasts).toEqual(["Close the picker open in this terminal first."]);
    expect(codex.pages).toHaveLength(1);
  });
});
