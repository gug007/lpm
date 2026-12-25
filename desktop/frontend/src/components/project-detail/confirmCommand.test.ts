import { describe, expect, it } from "vitest";
import type { ActionInfo } from "../../types";
import { confirmCommand } from "./confirmCommand";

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
