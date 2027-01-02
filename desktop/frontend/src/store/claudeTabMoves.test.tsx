// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePaneLeaf, makeTerminal } from "../paneTree";
import { requestClaudeTabMoves, useClaudeTabMoveRequests, useClaudeTabMoves } from "./claudeTabMoves";

let host: HTMLDivElement;
let root: Root;

const strip = () =>
  makePaneLeaf("p1", [makeTerminal("t1", "One"), makeTerminal("t2", "Two", { resumeCmd: "claude --resume s2" })]);
const treeRef = { current: strip() as ReturnType<typeof strip> | null };
const restoreSettled = { current: Promise.resolve() };

function Mover({ project, move }: { project: string; move: (id: string, account: string) => Promise<void> }) {
  useClaudeTabMoveRequests(project, { treeRef, restoreSettled }, move);
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useClaudeTabMoves.setState({ pending: [] });
  treeRef.current = strip();
  restoreSettled.current = Promise.resolve();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("useClaudeTabMoveRequests", () => {
  it("moves its project's tabs one at a time, once", async () => {
    const order: string[] = [];
    let finishFirst = () => {};
    const move = vi.fn((id: string) => {
      order.push(`start ${id}`);
      return id === "t1"
        ? new Promise<void>((done) => {
            finishFirst = () => {
              order.push("end t1");
              done();
            };
          })
        : Promise.resolve();
    });
    act(() => root.render(<Mover project="lpm" move={move} />));

    await act(async () => {
      requestClaudeTabMoves("other", ["x"], "side");
      requestClaudeTabMoves("lpm", ["t1", "t2"], "side");
    });
    expect(order).toEqual(["start t1"]);

    await act(async () => finishFirst());
    expect(order).toEqual(["start t1", "end t1", "start t2"]);
    expect(move).toHaveBeenCalledWith("t2", "side");
    expect(move).toHaveBeenCalledTimes(2);
    expect(useClaudeTabMoves.getState().pending).toEqual([{ projectName: "other", ids: ["x"], account: "side" }]);
  });

  it("keeps going after a move fails", async () => {
    const move = vi.fn((id: string) => (id === "t1" ? Promise.reject(new Error("no")) : Promise.resolve()));
    act(() => root.render(<Mover project="lpm" move={move} />));
    await act(async () => requestClaudeTabMoves("lpm", ["t1", "t2"], "side"));
    expect(move).toHaveBeenCalledWith("t2", "side");
  });
  it("waits for the tabs of a project opened for the move to be back", async () => {
    const move = vi.fn(async () => {});
    let back = () => {};
    treeRef.current = null;
    restoreSettled.current = new Promise((done) => (back = done));
    requestClaudeTabMoves("lpm", ["t1"], "side");
    await act(async () => root.render(<Mover project="lpm" move={move} />));
    expect(move).not.toHaveBeenCalled();
    treeRef.current = strip();
    await act(async () => back());
    expect(move).toHaveBeenCalledWith("t1", "side");
  });

  it("finds a tab by the conversation it came back with, and skips one that is gone", async () => {
    const move = vi.fn(async () => {});
    act(() => root.render(<Mover project="lpm" move={move} />));
    await act(async () => requestClaudeTabMoves("lpm", ["s2", "gone"], "side"));
    expect(move.mock.calls).toEqual([["t2", "side"]]);
  });

  it("finds a tab that came back with a new terminal by the conversation of its old one", async () => {
    const move = vi.fn(async () => {});
    act(() => root.render(<Mover project="lpm" move={move} />));
    await act(async () => requestClaudeTabMoves("lpm", ["t1", "old"], "side", { t1: "s2", old: "s2" }));
    expect(move.mock.calls).toEqual([
      ["t1", "side"],
      ["t2", "side"],
    ]);
  });
});
