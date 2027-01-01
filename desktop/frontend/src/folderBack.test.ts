import { beforeEach, expect, it, vi } from "vitest";

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
const saved = vi.hoisted(() => ({ count: 1 }));
vi.mock("./terminals", () => ({ countSavedTerminals: () => saved.count }));

import { terminalsStillSaved } from "./folderBack";
import { useTerminalTargets, type TerminalTargetInfo } from "./store/terminalTargets";
import { useUnsavedEdits } from "./store/unsavedEdits";

const shop = { name: "shop", root: "/p/shop" };

beforeEach(() => {
  saved.count = 1;
  useTerminalTargets.setState({ byProject: {} });
  useUnsavedEdits.setState({ tabs: new Map() });
});

it("brings back saved terminals once none is open, whatever other tabs are", () => {
  expect(terminalsStillSaved(shop)).toBe(true);
  useTerminalTargets.setState({ byProject: { shop: [{ id: "t" } as TerminalTargetInfo] } });
  expect(terminalsStillSaved(shop)).toBe(false);
  useTerminalTargets.setState({ byProject: { shop: [] } });
  saved.count = 0;
  expect(terminalsStillSaved(shop)).toBe(false);
});

it("leaves a file with unsaved edits alone", () => {
  const edits = { root: "/p/shop", dirty: new Set(["a.ts"]), save: vi.fn(), show: vi.fn() };
  useUnsavedEdits.getState().put("files-1", edits);
  expect(terminalsStillSaved(shop)).toBe(false);
  useUnsavedEdits.getState().put("files-1", { ...edits, root: "/p/other" });
  expect(terminalsStillSaved(shop)).toBe(true);
});
