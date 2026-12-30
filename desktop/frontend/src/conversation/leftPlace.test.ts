import { expect, it } from "vitest";
import { KeptFolds } from "../components/conversation/keptFolds";
import { keepLeftPlace, leftPlace, type LeftPlace } from "./leftPlace";

const at = (row: string, sessionId = "s"): LeftPlace => ({ sessionId, row, entry: row, top: -10, heights: new Map(), view: "normal", folds: new KeptFolds() });

it("keeps the newest place of each tab, for the session it's in", () => {
  keepLeftPlace("t1", at("a"));
  keepLeftPlace("t2", at("b"));
  keepLeftPlace("t1", at("c"));
  expect(leftPlace("t1", "s")?.row).toBe("c");
  expect(leftPlace("t2", "s")?.row).toBe("b");
  expect(leftPlace("t2", "cleared")).toBeUndefined();
});

it("forgets the place of a reader who left from the end", () => {
  keepLeftPlace("t1", at("a"));
  keepLeftPlace("t1", null);
  expect(leftPlace("t1", "s")).toBeUndefined();
});

it("lets the oldest go", () => {
  for (let i = 0; i < 60; i++) keepLeftPlace(`many-${i}`, at("a"));
  expect(leftPlace("many-0", "s")).toBeUndefined();
  expect(leftPlace("many-59", "s")).toBeDefined();
});
