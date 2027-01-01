// @vitest-environment happy-dom
import { SearchAddon } from "@xterm/addon-search";
import type { Terminal } from "@xterm/xterm";
import { expect, it } from "vitest";
import { findColors } from "./findColors";
import { openMouseTerminal } from "./mouseTerminal.fixtures";
import { clearFind, runFind } from "./terminalFind";

const OPTIONS = { caseSensitive: false, regex: false };

interface Ruler {
  _core: { _decorationService: { decorations: Iterable<{ marker: { line: number }; options: { overviewRulerOptions?: { color: string; position: string } } }> } };
}
const marks = (term: Terminal) =>
  [...(term as unknown as Ruler)._core._decorationService.decorations]
    .filter((d) => d.options.overviewRulerOptions)
    .map((d) => [d.marker.line, d.options.overviewRulerOptions!.color, d.options.overviewRulerOptions!.position]);

it("marks every match's place along the scroll bar, the current one brighter, until Find closes", async () => {
  const { term, write, dispose } = openMouseTerminal({ width: 8, height: 16 });
  const search = new SearchAddon();
  term.loadAddon(search);
  const text = Array.from({ length: 40 }, (_, i) => ([3, 20, 33].includes(i) ? "GET 500" : "GET 200")).join("\r\n");
  await write(text);
  const { matchOverviewRuler: mark, activeMatchColorOverviewRuler: current } = findColors(undefined);

  runFind({ term, search }, "500", "next", OPTIONS);
  expect(term.options.scrollbar?.width).toBe(14);
  expect(marks(term)).toEqual([[3, current, "full"], [20, mark, "full"], [33, mark, "full"]]);

  runFind({ term, search }, "500", "next", OPTIONS);
  expect(marks(term)).toEqual([[3, mark, "full"], [20, current, "full"], [33, mark, "full"]]);

  clearFind({ term, search });
  expect(marks(term)).toEqual([]);
  dispose();
});
