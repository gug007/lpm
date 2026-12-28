// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CLAUDE_ASK_FOLDED, CLAUDE_ASK_UNFOLDED } from "./agentDialogFold.fixtures";
import captured from "./agentDialogCaptured.fixtures.json";
import { parseAgentDialog, type AgentDialog } from "./agentDialog";

const pane = vi.hoisted(() => ({ rows: [] as string[], at: 0, unfold: vi.fn() }));
vi.mock("./components/InteractivePane", () => ({
  interactiveSessions: new Map([["t1", { term: {} }]]),
  interactivePaneOutputAt: () => pane.at,
}));
vi.mock("./components/terminal/screenDialog", () => ({ screenDialog: () => parseAgentDialog(pane.rows, 80) }));
vi.mock("./conversation/agentScreen", () => ({ screenRows: () => pane.rows, screenCols: () => 80 }));
vi.mock("./components/terminal/unfoldDialog", () => ({ unfoldDialog: pane.unfold }));
vi.mock("./terminal-io", () => ({ sendTerminalInput: vi.fn() }));

import { useAgentDialog } from "./agentDialogScreen";

let root: Root;
const drawn: (number | null)[] = [];
function Card({ seen }: { seen?: AgentDialog | null }) {
  const dialog = useAgentDialog("t1", seen);
  drawn.push(dialog ? (dialog.folded ?? 0) : null);
  return null;
}
const draw = (rows: string[]) => Object.assign(pane, { rows, at: pane.at + 1 });
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  drawn.length = 0;
  pane.unfold.mockReset();
  draw(CLAUDE_ASK_FOLDED);
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

const mount = () => act(async () => root.render(<Card />));

it("never shows the half of a question Claude is about to draw whole", async () => {
  pane.unfold.mockResolvedValue(true);
  await mount();
  await wait(100);
  draw(CLAUDE_ASK_UNFOLDED);
  await wait(60);
  expect(new Set(drawn)).toEqual(new Set([null, 0]));
});

it("shows a cut-off question whose rest never comes", async () => {
  pane.unfold.mockResolvedValue(true);
  await mount();
  await wait(800);
  expect(drawn.at(-1)).toBeNull();
  await wait(200);
  expect(drawn.at(-1)).toBe(6);
});

it("shows a cut-off question at once where its terminal can't grow", async () => {
  pane.unfold.mockResolvedValue(false);
  await mount();
  expect(drawn.at(-1)).toBe(6);
});

it("makes room for the answers a list has none for, and holds the cut one back meanwhile", async () => {
  draw(captured.find((screen) => screen.name === "a list cut short below")!.rows);
  pane.unfold.mockResolvedValue(true);
  await mount();
  expect(pane.unfold).toHaveBeenCalledWith("t1", 36);
  await wait(800);
  expect(drawn.at(-1)).toBeNull();
  draw(CLAUDE_ASK_UNFOLDED);
  await wait(400);
  expect(drawn.at(-1)).toBe(0);
});

it("goes on showing what another card has of a cut-off question until it's read", async () => {
  pane.unfold.mockResolvedValue(false);
  await act(async () => root.render(<Card seen={parseAgentDialog(CLAUDE_ASK_FOLDED, 80)} />));
  expect(new Set(drawn)).toEqual(new Set([6]));
});
