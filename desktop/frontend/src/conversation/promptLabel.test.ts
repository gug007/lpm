import { expect, it } from "vitest";
import { promptLabel, promptsWith } from "./promptLabel";

it("puts a prompt's own words on one line, without what it quotes", () => {
  expect(promptLabel("> The handler throws\n\nFix it and\nadd a test")).toEqual({ label: "Fix it and add a test", video: false });
  expect(promptLabel("> Only a quote").label).toContain("Only a quote");
});

it("finds the prompts that hold every word typed, in their order", () => {
  const prompts = ["Fix the Queue", "Add a test for the queue", "Ship it"].map((text) => ({ item: { text } }));
  const found = (query: string) => promptsWith(prompts, query).map(({ item }) => item.text);
  expect(found("queue")).toEqual(["Fix the Queue", "Add a test for the queue"]);
  expect(found("queue  test")).toEqual(["Add a test for the queue"]);
  expect(found(" ")).toHaveLength(3);
  expect(found("nothing")).toEqual([]);
});
