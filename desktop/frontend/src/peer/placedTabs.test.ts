import { expect, it } from "vitest";
import { notePlacedTab, takePlacedTabs } from "./placedTabs";

it("answers the first listing that holds a tab placed here, and only that one", () => {
  notePlacedTab("peer-1-a");
  expect(takePlacedTabs(["peer-1-b"])).toBe(false);
  expect(takePlacedTabs(["peer-1-b", "peer-1-a"])).toBe(true);
  expect(takePlacedTabs(["peer-1-b", "peer-1-a"])).toBe(false);
});
