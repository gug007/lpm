// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionInfo } from "../../types";
import { ActionInputsModal } from "./ActionInputsModal";

const input = (key: string, label: string, over = {}) => ({
  key,
  label,
  type: "text",
  required: true,
  placeholder: "",
  default: "",
  persist: false,
  ...over,
});
const options = [
  { label: "Staging", value: "staging" },
  { label: "Production", value: "production" },
];
const deploy = {
  name: "deploy",
  label: "Deploy",
  cmd: "./deploy.sh --env {{env}} --version {{version}} --token {{token}}",
  inputs: [
    input("env", "Environment", { type: "radio", options, default: "staging" }),
    input("version", "Version"),
    input("token", "Deploy token", { type: "password" }),
  ],
} as unknown as ActionInfo;

let container: HTMLDivElement;
let root: Root;
const command = () => document.querySelector("code")?.textContent;
const type = (selector: string, value: string) =>
  act(() => {
    const field = document.querySelector<HTMLInputElement>(selector)!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
const onSubmit = vi.fn();
const draw = (action: ActionInfo) =>
  act(() =>
    root.render(<ActionInputsModal projectName="shop" action={action} onCancel={vi.fn()} onSubmit={onSubmit} />),
  );

beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("an action's form", () => {
  it("fills in the command it runs with every answer", () => {
    draw(deploy);
    expect(command()).toBe("./deploy.sh --env staging --version Version --token Deploy token");
    const production = [...document.querySelectorAll("button")].find((b) => b.textContent === "Production")!;
    act(() => production.click());
    type("input[type=text]", "v2.8.2");
    type("input[type=password]", "hunter2");
    expect(command()).toBe("./deploy.sh --env production --version v2.8.2 --token ••••••");
    expect(document.querySelector("code")!.innerHTML).not.toContain("hunter2");
  });

  it("shows a typed password when asked, and nowhere else", () => {
    draw(deploy);
    type("input[type=text]", "v2.8.2");
    type("input[type=password]", "dpl_7Hk2pQ9xR4 ");
    const eye = (name: string) => document.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`);
    const token = () => document.querySelector<HTMLInputElement>('input[aria-label="Deploy token"]')!;
    act(() => eye("Show Deploy token")!.click());
    expect(token().type).toBe("text");
    expect(token().value).toBe("dpl_7Hk2pQ9xR4 ");
    expect(command()).toContain("--token ••••••");
    act(() => document.querySelector("form")!.requestSubmit());
    expect(onSubmit).toHaveBeenCalledWith({ env: "staging", version: "v2.8.2", token: "dpl_7Hk2pQ9xR4 " });
    act(() => eye("Hide Deploy token")!.click());
    expect(token().type).toBe("password");
    expect(document.querySelectorAll('[aria-label^="Show"]')).toHaveLength(1);
    expect(eye("Show Deploy token")!.tabIndex).toBe(0);

    act(() => eye("Show Deploy token")!.click());
    act(() => root.render(null));
    draw(deploy);
    expect(token().type).toBe("password");
  });

  it("shows no command for an action without one", () => {
    draw({ ...deploy, cmd: "" });
    expect(document.querySelector("code")).toBeNull();
  });
});
