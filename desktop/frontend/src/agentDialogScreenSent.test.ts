import { beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "./agentDialog";

const pane = vi.hoisted(() => ({ dialog: null as AgentDialog | null, typed: [] as string[], take: (_data: string) => {} }));
vi.mock("./components/InteractivePane", () => ({
  interactiveSessions: new Map([["t", { term: {} }]]),
  interactivePaneOutputAt: () => 0,
}));
vi.mock("./components/terminal/screenDialog", () => ({ screenDialog: () => pane.dialog }));
vi.mock("./conversation/agentScreen", async (original) => ({
  ...(await original<typeof import("./conversation/agentScreen")>()),
  screenRows: () => [],
  screenCols: () => 80,
}));
vi.mock("./components/terminal/unfoldDialog", () => ({ unfoldDialog: vi.fn(async () => false) }));
vi.mock("./terminal-io", () => ({
  sendTerminalInput: async (_id: string, data: string) => {
    pane.typed.push(data);
    pane.take(data);
  },
}));

import { actOnMcpForm, showAgentDialog } from "./agentDialogScreen";

const form = (value: string, error?: string): AgentDialog => ({
  question: "Who is it for?",
  details: [],
  options: [],
  mcpForm: {
    server: "releases",
    message: "Who is it for?",
    fields: [{ label: "Email", kind: "text", required: true, value, description: "", current: true, ...(error && { error }) }],
    above: 0,
    below: 0,
  } as AgentDialog["mcpForm"],
});

const tabs = (at: number) => ["Color", "Size"].map((label, i) => ({ label, done: false, current: i === at }));
const asks = (question: string, at: number): AgentDialog => ({
  question,
  details: [],
  options: [{ key: "1", label: "One", description: "", selected: true, typed: false }],
  tabs: tabs(at),
});

beforeEach(() => {
  pane.typed = [];
  pane.take = () => {};
});

it("accepts a form whose refused field was put right since the card last read it", async () => {
  const refused = form("sam", "Enter an email address");
  pane.dialog = form("sam@example.com");
  expect(await actOnMcpForm("t", refused, { kind: "accept" })).toBe("sent");
  expect(pane.typed.length).toBeGreaterThan(0);
});

it("sends nothing to another form", async () => {
  const other = form("");
  other.mcpForm = { ...other.mcpForm!, message: "Which release?" };
  pane.dialog = other;
  expect(await actOnMcpForm("t", form(""), { kind: "accept" })).toBe("changed");
  expect(pane.typed).toEqual([]);
});

it("goes back to a form's question to answer it", async () => {
  const [color, size] = [asks("Which color?", 0), asks("Which size?", 1)];
  pane.dialog = size;
  pane.take = () => (pane.dialog = color);
  expect(await showAgentDialog("t", color)).toBe(true);
  expect(pane.typed).toEqual(["\x1b[D"]);
});

it("doesn't look for a question its form is no longer up for", async () => {
  pane.dialog = { ...asks("Deploy it?", 0), tabs: undefined };
  expect(await showAgentDialog("t", asks("Which color?", 0))).toBe(false);
  expect(pane.typed).toEqual([]);
});
