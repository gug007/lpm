// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SecretState } from "../../envSecret";

const backend = vi.hoisted(() => ({
  stores: { keychain: "macos", onePassword: true },
  states: {} as Record<string, unknown>,
  asked: [] as [string[], boolean][],
  saved: [] as string[][],
}));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {} }));
vi.mock("../../../bridge/commands", () => ({
  EnvSecretStores: async () => backend.stores,
  EnvSecretStates: async (_project: string, values: string[], ask: boolean) => {
    backend.asked.push([values, ask]);
    return Object.fromEntries(values.map((v) => [v, backend.states[v] ?? { state: "missing", message: "" }]));
  },
  SaveEnvSecret: async (...args: string[]) => {
    backend.saved.push(args);
    backend.states[args[1]] = { state: "found", message: "" };
  },
  OnePasswordItems: async () => [
    { id: "i1", title: "AWS", vault: "Dev", vaultId: "v1" },
    { id: "i2", title: "Stripe", vault: "Dev", vaultId: "v1" },
  ],
  OnePasswordFields: async () => [
    { label: "secret key", section: "", reference: "op://Dev/Stripe/secret key", secret: true },
  ],
}));

import { EnvValueField } from "./EnvValueField";

let container: HTMLDivElement;
let root: Root;
let value: string;

function Field({ start, name = "STRIPE_KEY" }: { start: string; name?: string }) {
  const [current, setCurrent] = useState(start);
  value = current;
  return (
    <EnvValueField projectName="shop" name={name} value={current} onChange={setCurrent} inputClassName="field" />
  );
}

const show = (start: string, name?: string) => act(async () => root.render(<Field start={start} name={name} />));
const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim().startsWith(text) || b.getAttribute("aria-label")?.startsWith(text),
  )!;
const click = (text: string) => act(async () => button(text).click());
const setInput = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const type = (selector: string, text: string) =>
  act(async () => {
    const el = document.querySelector<HTMLInputElement>(selector)!;
    setInput.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
const state = (name: SecretState["state"], message = ""): SecretState => ({ state: name, message });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(backend, { stores: { keychain: "macos", onePassword: true }, states: {}, asked: [], saved: [] });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("moves a typed value into the Keychain and leaves its name", async () => {
  await show("sk_live_1");
  await click("Where the value is kept");
  await click("Keychain on this Mac");
  expect(document.querySelector<HTMLInputElement>('input[type="password"]')!.value).toBe("sk_live_1");
  await click("Save");
  expect(backend.saved).toEqual([["shop", "keychain://shop/STRIPE_KEY", "sk_live_1"]]);
  expect(value).toBe("keychain://shop/STRIPE_KEY");
  expect(container.textContent).toContain("Found");
});

it("asks for a name before keeping anything", async () => {
  await show("sk_live_1", "");
  await click("Where the value is kept");
  await click("Keychain on this Mac");
  expect(document.body.textContent).toContain("Name the variable first.");
  expect(button("Save")).toBeUndefined();
});

it("uses a secret this variable already has in the Keychain", async () => {
  backend.states["keychain://shop/STRIPE_KEY"] = state("found");
  await show("");
  await click("Where the value is kept");
  await click("Keychain on this Mac");
  expect(value).toBe("keychain://shop/STRIPE_KEY");
  expect(backend.saved).toEqual([]);
});

it("picks an item and its field from 1Password", async () => {
  backend.states["op://Dev/Stripe/secret key"] = state("found");
  await show("");
  await click("Where the value is kept");
  await click("1Password");
  await type('input[aria-label="Search 1Password"]', "stri");
  await click("Stripe");
  await click("secret key");
  expect(value).toBe("op://Dev/Stripe/secret key");
  expect(container.textContent).toContain("Dev › Stripe › secret key");
  expect(container.textContent).toContain("Found");
});

it("takes a pasted reference", async () => {
  await show("");
  await click("Where the value is kept");
  await click("1Password");
  await type('input[aria-label="Search 1Password"]', "op://Dev/Sentry/token");
  await click("Dev › Sentry › token");
  expect(value).toBe("op://Dev/Sentry/token");
});

const enter = (text: string, inputType: string) =>
  act(async () => {
    const el = document.querySelector<HTMLInputElement>('input[placeholder="value"]')!;
    el.focus();
    setInput.call(el, text);
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
  });

it("lets a reference be typed to its end", async () => {
  const reference = "op://Dev/Stripe/key";
  await show("");
  for (let end = 1; end <= reference.length; end++) await enter(reference.slice(0, end), "insertText");
  expect(value).toBe(reference);
  expect(backend.asked).toEqual([]);
  expect(container.textContent).not.toContain("Dev › Stripe › key");

  await act(async () => document.querySelector<HTMLInputElement>('input[placeholder="value"]')!.blur());
  expect(container.textContent).toContain("Dev › Stripe › key");
  expect(backend.asked).toEqual([[[reference], false]]);
});

it("reads a reference pasted into the field at once", async () => {
  await show("");
  await enter("op://Dev/Stripe/key", "insertFromPaste");
  expect(container.textContent).toContain("Dev › Stripe › key");
});

it("never asks 1Password until told to", async () => {
  backend.states["op://Dev/Stripe/key"] = state("unknown");
  await show("op://Dev/Stripe/key");
  expect(backend.asked.map(([, ask]) => ask)).toEqual([false]);
  backend.states["op://Dev/Stripe/key"] = state("missing", "1Password has no “Dev › Stripe › key”.");
  await click("Check");
  expect(backend.asked.at(-1)).toEqual([["op://Dev/Stripe/key"], true]);
  expect(container.textContent).toContain("Not found");
  expect(container.textContent).toContain("1Password has no “Dev › Stripe › key”.");
});

it("explains the setup when the tool is missing", async () => {
  backend.stores = { keychain: "linux", onePassword: false };
  await show("");
  await click("Where the value is kept");
  expect(document.body.textContent).toContain("Kept on this computer");
  await click("1Password");
  expect(document.body.textContent).toContain("Set up 1Password");
});

it("goes back to a plain value with nothing left behind", async () => {
  backend.states["keychain://shop/KEY"] = state("found");
  await show("keychain://shop/KEY");
  await click("Keychain, shop › KEY");
  await click("Plain text");
  expect(value).toBe("");
});
