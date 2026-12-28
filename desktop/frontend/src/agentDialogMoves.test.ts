import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "./agentDialog";
import { movesLand, noteMove } from "./agentDialogMoves";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const DRAWN_MS = 100;
const row = (key: string, on: string, more = {}) => ({ key, label: `Row ${key}`, description: "", selected: key === on, typed: false, ...more });

/** A question with `on` highlighted, which takes several answers (`many`) or one. */
function asked(on: string, many: boolean, own = true): AgentDialog {
  const box = many ? { checked: false } : {};
  return {
    question: "Which pages?",
    details: [],
    options: [row("1", on, box), row("2", on, box), row("3", on, own ? { ...box, typed: true, input: true, text: "" } : {})],
    ...(many && { submit: row("\t", on) }),
  };
}

let terminals = 0;

/** How long `keys` pressed on `from` hold up the next answer, when the screen then
 *  shows `to`; null when they never land. */
async function heldUp(from: AgentDialog, to: AgentDialog, keys: number[]): Promise<number | null> {
  const id = `t${terminals++}`;
  const start = Date.now();
  for (const by of keys) noteMove(id, from, by);
  let took: number | null = null;
  void movesLand(id, () => (Date.now() - start < DRAWN_MS ? from : to)).then((landed) => {
    if (landed) took = Date.now() - start;
  });
  await vi.advanceTimersByTimeAsync(3000);
  return took;
}

const soon = (took: number | null) => took !== null && took >= DRAWN_MS && took < 2 * DRAWN_MS;

describe("keys that move the highlight of a question", () => {
  it("go up from the first answer to the box for one's own words, not to Submit under it", async () => {
    expect(await heldUp(asked("1", true), asked("3", true), [-1])).toSatisfy(soon);
    expect(await heldUp(asked("1", true), asked("2", true), [-1, -1])).toSatisfy(soon);
    expect(await heldUp(asked("1", false), asked("3", false), [-1])).toSatisfy(soon);
  });

  it("stay on the last row, which the next ones go from", async () => {
    expect(await heldUp(asked("\t", true), asked("\t", true), [1])).toBe(0);
    expect(await heldUp(asked("3", false), asked("3", false), [1])).toBe(0);
    expect(await heldUp(asked("\t", true), asked("3", true), [1, -1])).toSatisfy(soon);
  });

  it("wait for the row they go to, not another drawn on the way", async () => {
    expect(await heldUp(asked("1", true), asked("2", true), [1, 1])).toBeNull();
  });

  it("start over in a dialog that isn't Claude's own question", async () => {
    expect(await heldUp(asked("1", false, false), asked("3", false, false), [-1])).toSatisfy(soon);
    expect(await heldUp(asked("3", false, false), asked("1", false, false), [1])).toSatisfy(soon);
  });
});
