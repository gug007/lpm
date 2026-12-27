import { expect, it } from "vitest";
import { menuOptionProblem } from "./menuOptions";

it("names the first option that has a name and nothing to run", () => {
  const ok = { label: "Production", cmd: "deploy" };
  expect(menuOptionProblem([ok, { label: " ", cmd: "" }])).toBeNull();
  expect(menuOptionProblem([ok, { label: "Staging ", cmd: " " }, { label: "QA", cmd: "" }])).toBe("Staging needs a command");
  expect(menuOptionProblem([{ label: "Pages", cmd: "", yamlOnly: true }])).toBe("Only the YAML tab can save Pages");
});
