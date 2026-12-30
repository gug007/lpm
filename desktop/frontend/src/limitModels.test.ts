import { expect, it } from "vitest";
import { claudeModelsLeft, otherClaudeModel } from "./limitModels";

const left = (ranOut?: string) => claudeModelsLeft(ranOut).map((m) => m.label);

it("offers the strongest model left first, then the rest without the one that ran out", () => {
  expect(left("Fable")).toEqual(["Opus", "Sonnet", "Haiku"]);
  expect(left("Opus")).toEqual(["Sonnet", "Fable", "Haiku"]);
  expect(left("Sonnet")).toEqual(["Opus", "Fable", "Haiku"]);
  expect(left()).toEqual(["Opus", "Fable", "Sonnet", "Haiku"]);
  expect(otherClaudeModel("Fable")).toMatchObject({ value: "opus", label: "Opus" });
});
