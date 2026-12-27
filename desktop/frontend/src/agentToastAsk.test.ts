// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "./agentDialog";

const world = vi.hoisted(() => ({ dialog: null as unknown, drawnAt: 1, read: vi.fn(), peer: vi.fn() }));
vi.mock("../bridge/commands", () => ({ AgentAskRead: world.peer }));
vi.mock("./agentDialogScreen", () => ({ readCardDialog: world.read }));
vi.mock("./components/InteractivePane", () => ({ interactivePaneOutputAt: () => world.drawnAt }));
vi.mock("./peer/markers", () => ({ isPeerName: (name: string) => name.startsWith("peer-") }));

import { askText, followAsk } from "./agentToastAsk";

const ask = (question: string, details: string[] = []) => ({ question, details, options: [] }) as AgentDialog;

beforeEach(() => {
  vi.useFakeTimers();
  world.drawnAt = 1;
  world.read.mockReset();
  world.read.mockImplementation(() => world.dialog);
  world.peer.mockReset();
});
afterEach(() => vi.useRealTimers());

it("says the question with the command it is about", () => {
  const shell = ask("Do you want to proceed?", ["Bash command", "Deploys the site", "npm run deploy"]);
  expect(askText(shell)).toBe("Do you want to proceed?\nnpm run deploy");
  expect(askText(null)).toBeUndefined();
});

it("reads the screen only as it draws, until it's stopped", () => {
  const say = vi.fn();
  world.dialog = null;
  const stop = followAsk("web", "%1", say);
  vi.advanceTimersByTime(3000);
  expect(world.read).toHaveBeenCalledTimes(1);
  expect(say).not.toHaveBeenCalled();

  world.dialog = ask("Which layout?");
  world.drawnAt = 2;
  vi.advanceTimersByTime(1000);
  expect(say).toHaveBeenLastCalledWith("Which layout?");

  stop();
  world.drawnAt = 3;
  vi.advanceTimersByTime(3000);
  expect(world.read).toHaveBeenCalledTimes(2);
});

it("asks a paired computer again when its agent hadn't drawn the question yet", async () => {
  const say = vi.fn();
  world.peer
    .mockResolvedValueOnce({ dialog: null, key: "codex_1" })
    .mockResolvedValue({ dialog: { ...ask("Push to main?"), id: "a" }, key: "codex_1" });
  followAsk("peer-studio-web", "%1", say);
  await vi.advanceTimersByTimeAsync(0);
  expect(say).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(800);
  expect(say).toHaveBeenCalledWith("Push to main?");
  await vi.advanceTimersByTimeAsync(5000);
  expect(world.peer).toHaveBeenCalledTimes(2);
});
