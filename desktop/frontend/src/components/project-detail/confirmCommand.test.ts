import { describe, expect, it } from "vitest";
import type { ActionInfo } from "../../types";
import { commandParts, confirmCommand } from "./confirmCommand";

const input = (key: string, type = "text") => ({ key, label: key, type, required: false, placeholder: "", default: "", persist: false });
const deploy = {
  name: "deploy",
  label: "Deploy",
  cmd: 'deploy --env {{env}} --note "{{note}}" --token {{token}}',
  inputs: [input("env"), input("note"), input("token", "password")],
} as ActionInfo;

describe("confirmCommand", () => {
  it("fills the answers in as the run does, and hides the secret ones", () => {
    const shown = confirmCommand(deploy, { env: "production", note: "Ana Smith", token: "s3cret value" });
    expect(shown).toBe(`deploy --env production --note "\"'Ana Smith'\"" --token ••••••`.replaceAll("\\", ""));
    expect(shown).not.toContain("s3cret");
  });

  it("shows a command that asks nothing as it is", () => {
    expect(confirmCommand({ ...deploy, cmd: "npm run deploy\n", inputs: undefined }, {})).toBe("npm run deploy");
  });
});

describe("commandParts", () => {
  const read = (values: Record<string, string>, action = deploy) =>
    commandParts(action, values).map(({ text, from }) => (from ? `<${from} ${text}>` : text)).join("");

  it("names each question until it's answered", () => {
    const named = { ...deploy, inputs: [{ ...input("env"), label: "Environment" }, input("note"), input("token", "password")] };
    expect(read({}, named)).toBe('deploy --env <question Environment> --note "<question note>" --token <question token>');
    expect(read({ env: "staging" }, named)).toContain("--env <answer staging> ");
  });

  it("reads as the confirmation does once all are", () => {
    const values = { env: "production", note: "Ana Smith", token: "s3cret value" };
    const parts = commandParts(deploy, values);
    expect(parts.map((part) => part.text).join("")).toBe(confirmCommand(deploy, values));
    expect(parts.at(-1)).toEqual({ text: "••••••", from: "answer" });
  });

  it("finds answers inside backticks, and in a command that uses one twice", () => {
    const twice = { ...deploy, cmd: "echo `date {{env}}` {{env|raw}}\n" };
    expect(read({ env: "+%F" }, twice)).toBe("echo `date <answer +%F>` <answer +%F>");
  });

  it("never shows a secret, whatever it's made of", () => {
    for (const token of ["a", "$(x)", "it's", "{{env}}", "\uE002x"]) {
      expect(read({ env: "x", note: "y", token })).toBe('deploy --env <answer x> --note "<answer y>" --token <answer ••••••>');
    }
  });

  it("is nothing for an action with no command", () => {
    expect(commandParts({ ...deploy, cmd: "" }, {})).toEqual([]);
  });
});
