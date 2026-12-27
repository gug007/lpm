// @vitest-environment happy-dom
import { Terminal } from "@xterm/xterm";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({ LoadSettings: async () => ({}), SaveSettings: async () => {} }));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { useSettingsStore } from "./store/settings";
import { HistoryAddon, terminalHistoryOf } from "./terminalHistory";

afterEach(() => useSettingsStore.setState({ terminalHistoryLines: undefined }));

const open = () => {
  const term = new Terminal({ cols: 40, rows: 10, allowProposedApi: true });
  term.loadAddon(new HistoryAddon());
  return term;
};
const print = (term: Terminal, from: number, to: number) =>
  new Promise<void>((done) => {
    const lines = Array.from({ length: to - from + 1 }, (_, i) => `line ${from + i}\r\n`);
    term.write(lines.join(""), done);
  });
const first = (term: Terminal) => term.buffer.normal.getLine(0)!.translateToString(true);

it("keeps 10,000 lines until more are picked", async () => {
  expect([undefined, 0, 20_000, "50000"].map(terminalHistoryOf)).toEqual([10_000, 10_000, 10_000, 10_000]);
  const term = open();
  await print(term, 1, 12_000);
  expect(first(term)).toBe("line 1992");
});

it("holds the first line of a 40,000 line log once 50,000 are picked", async () => {
  useSettingsStore.setState({ terminalHistoryLines: 50_000 });
  const term = open();
  await print(term, 1, 40_000);
  expect(first(term)).toBe("line 1");
});

it("keeps what an open terminal holds when it's raised, and stops at the terminal's end", async () => {
  const term = open();
  await print(term, 1, 9_000);
  useSettingsStore.setState({ terminalHistoryLines: 100_000 });
  await print(term, 9_001, 30_000);
  expect(first(term)).toBe("line 1");
  term.dispose();
  expect(() => useSettingsStore.setState({ terminalHistoryLines: 50_000 })).not.toThrow();
});
