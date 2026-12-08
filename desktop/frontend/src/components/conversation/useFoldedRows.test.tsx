// @vitest-environment happy-dom
import { act, type RefObject } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import type { ConversationRow } from "../../conversation/rows";
import { useFoldedRows } from "./useFoldedRows";

const row = (id: string, over?: true): ConversationRow => ({ kind: "steps", id, steps: [], over });

it("holds the runs that folded since they were drawn, and not one drawn folded", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let folded: RefObject<Set<string>> | undefined;
  const Rows = ({ rows }: { rows: ConversationRow[] }) => {
    folded = useFoldedRows(rows);
    return null;
  };
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Rows rows={[row("a", true), row("b"), row("c")]} />));
  expect([...folded!.current]).toEqual([]);
  act(() => root.render(<Rows rows={[row("a", true), row("b", true), row("c")]} />));
  expect([...folded!.current]).toEqual(["b"]);
  act(() => root.unmount());
});
