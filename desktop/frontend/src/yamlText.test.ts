import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { yamlText } from "./yamlText";

const LONG = `node report.js --from 2026-01-01 --columns date,customer,amount,status --sort amount --limit 50`;

function withName(source: string): string {
  const doc = YAML.parseDocument(source);
  doc.set("name", "app");
  return yamlText(doc, source);
}

describe("yamlText", () => {
  it.each([
    ["a long command", `name: x\nservices:\n  report: ${LONG}\n`],
    ["a tight list", "name: x\nprofiles:\n  full: [api, web]\n"],
    ["a padded list", "name: x\nprofiles:\n  full: [ api, web ]\n"],
    ["a list level with its key", "name: x\nprofiles:\n  full:\n  - api\n  - web\n"],
    ["a list under its key", "name: x\nprofiles:\n  full:\n    - api\n    - web\n"],
    ["a script", "name: x\nactions:\n  go:\n    cmd: |\n      one\n\n      two\n"],
  ])("leaves %s as it's written", (_, source) => {
    expect(withName(source)).toBe(source.replace("name: x", "name: app"));
  });

  it("doesn't join a command the file wraps", () => {
    const wrapped = "name: x\nservices:\n  report: node report.js --from 2026-01-01 --columns date,customer,amount\n    --sort amount --limit 50\n";
    expect(withName(wrapped).split("\n")).toHaveLength(wrapped.split("\n").length);
  });
});
