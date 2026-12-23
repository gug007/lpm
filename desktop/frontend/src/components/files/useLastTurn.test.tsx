// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LastTurn, TurnChanges } from "./useLastTurn";

const git = vi.hoisted(() => ({
  turn: null as LastTurn | null,
  error: "",
  asked: 0,
  changed: (_files: string[] | null) => {},
}));

vi.mock("../../../bridge/commands", () => ({
  GitLastTurn: vi.fn(async () => {
    git.asked++;
    if (git.error) throw new Error(git.error);
    return git.turn;
  }),
}));
vi.mock("../../hooks/useGitChanged", () => ({
  useGitChanged: (_root: string, onChanged: (files: string[] | null) => void) => {
    git.changed = onChanged;
  },
}));

import { prefixRoot } from "../../peer/markers";
import { turnCaption, useLastTurn } from "./useLastTurn";

const turn = (over: Partial<LastTurn> = {}): LastTurn => ({
  base: "start",
  head: "end",
  at: Date.now(),
  agent: "claude",
  running: false,
  files: [{ path: "a.ts", status: "modified" }],
  ...over,
});

let container: HTMLDivElement;
let root: Root;
let changes: TurnChanges;

function Harness({ at = "/p", shown = false }) {
  changes = useLastTurn(at, true, shown);
  return null;
}

const run = (fn: () => unknown) =>
  act(async () => {
    await fn();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const show = (props: Parameters<typeof Harness>[0]) => run(() => root.render(<Harness {...props} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(git, { turn: turn(), error: "", asked: 0 });
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => run(() => root.unmount()));

it("follows a turn's every edit only while it is the one reviewed", async () => {
  await show({});
  expect(git.asked).toBe(1);
  await run(() => git.changed(["a.ts"]));
  await run(() => git.changed(["b.ts"]));
  expect(git.asked).toBe(1);
  // The turn was saved as over.
  await run(() => git.changed(null));
  expect(git.asked).toBe(2);

  await run(() => git.changed(["a.ts"]));
  await show({ shown: true });
  expect(git.asked).toBe(3);
  git.turn = turn({ base: "end", head: "now", running: true });
  await run(() => git.changed(["a.ts"]));
  expect(changes).toMatchObject({ status: "ready", turn: { head: "now", running: true } });
});

it("tells a paired computer that is too old from one with no turn", async () => {
  git.turn = null;
  await show({});
  expect(changes).toEqual({ status: "ready", turn: null });
  git.error = "Command git_last_turn not found";
  await show({ at: prefixRoot("a1b2c3d4", "/q") });
  expect(changes).toMatchObject({ status: "error", message: expect.stringContaining("Update lpm on") });
});

it("says whose turn it was", () => {
  expect(turnCaption(turn({ running: true }))).toBe("Claude Code’s turn, still going");
  expect(turnCaption(turn({ agent: "" }))).toMatch(/^The turn, /);
});
