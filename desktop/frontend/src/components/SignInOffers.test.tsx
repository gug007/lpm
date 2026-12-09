// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignInOffer } from "../signin";

const mocks = vi.hoisted(() => ({
  offers: [] as SignInOffer[],
  save: vi.fn((..._args: unknown[]) => Promise.resolve()),
  dismiss: vi.fn((..._args: unknown[]) => Promise.resolve()),
}));

vi.mock("../../bridge/commands", () => ({
  SignInOffers: vi.fn(() => Promise.resolve(mocks.offers)),
  SignInSave: mocks.save,
  SignInDismiss: mocks.dismiss,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { SignInOffers } from "./SignInOffers";

const offer = (over: Partial<SignInOffer> = {}): SignInOffer => ({
  id: "o1",
  project: "storefront",
  agent: "Codex",
  site: "auth.acme.dev",
  asked: "console.acme.dev",
  username: "dev@acme.dev",
  update: false,
  rule: "ask",
  share: "only",
  sharedWith: [],
  code: "none",
  hasKey: false,
  sensitive: false,
  touchId: true,
  projects: ["docs", "api"],
  ...over,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.save.mockClear();
  mocks.dismiss.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function button(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(label));
}

function choice(label: string): HTMLInputElement {
  const row = [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label));
  return row!.querySelector("input")!;
}

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function show(o: SignInOffer) {
  mocks.offers = [o];
  await act(async () => {
    root.render(<SignInOffers />);
  });
}

describe("SignInOffers", () => {
  it("saves what the person signed in with, for this project only and asking each time", async () => {
    await show(offer());
    const text = document.body.textContent ?? "";
    expect(text).toContain("Save this login for agents");
    expect(text).toContain("storefront · you signed in to auth.acme.dev");
    expect(text).toContain("lpm fills it only on this exact address, and uses it when an agent asks for console.acme.dev.");
    expect(text).toContain("Taken from your sign-in just now");
    expect(text).toContain("storefront and other projects I pick");
    await act(async () => button("Save login")?.click());
    expect(mocks.save).toHaveBeenCalledWith("o1", {
      username: "dev@acme.dev",
      share: "only",
      projects: [],
      code: "none",
      key: "",
      rule: "ask",
    });
  });

  it("needs the projects picked and the authenticator key before saving", async () => {
    await show(offer());
    await act(async () => choice("storefront and other projects I pick").click());
    expect(button("Save login")?.disabled).toBe(true);
    await act(async () => button("api")?.click());
    await act(async () => choice("Authenticator key").click());
    expect(button("Save login")?.disabled).toBe(true);
    await type(document.querySelector<HTMLInputElement>('input[aria-label="Authenticator setup key"]')!, " JBSWY3DPEHPK3PXP ");
    await act(async () => choice("Always, without asking").click());
    await act(async () => button("Save login")?.click());
    expect(mocks.save).toHaveBeenCalledWith("o1", {
      username: "dev@acme.dev",
      share: "pick",
      projects: ["api"],
      code: "key",
      key: "JBSWY3DPEHPK3PXP",
      rule: "always",
    });
  });

  it("suggests Touch ID for an account that reaches email or money, and warns before Always", async () => {
    await show(offer({ sensitive: true, rule: "touchId", site: "mail.acme.dev", asked: "" }));
    expect(document.body.textContent).toContain("Suggested");
    expect(choice("Ask with Touch ID").checked).toBe(true);
    expect(document.body.textContent).not.toContain("reach your email");
    await act(async () => choice("Always, without asking").click());
    expect(document.body.textContent).toContain("This account can reach your email, money or other accounts.");
  });

  it("keeps no two-factor choice when the person always signs in themselves, and has no Touch ID without it", async () => {
    await show(offer({ touchId: false }));
    expect(document.body.textContent).not.toContain("Ask with Touch ID");
    await act(async () => choice("Authenticator key").click());
    await act(async () => choice("Don’t fill it").click());
    expect(document.body.textContent).not.toContain("Two-factor code");
    await act(async () => button("Save login")?.click());
    expect(mocks.save).toHaveBeenCalledWith("o1", expect.objectContaining({ code: "none", key: "", rule: "self" }));
  });

  it("starts an update on the saved login's sharing and code, and keeps its authenticator key", async () => {
    await show(
      offer({ update: true, rule: "always", share: "pick", sharedWith: ["api"], code: "key", hasKey: true }),
    );
    expect(choice("storefront and other projects I pick").checked).toBe(true);
    expect(choice("Authenticator key").checked).toBe(true);
    expect(document.querySelector<HTMLInputElement>('input[aria-label="Authenticator setup key"]')?.placeholder).toBe(
      "Saved key kept · paste a new one to replace it",
    );
    await act(async () => button("Update login")?.click());
    expect(mocks.save).toHaveBeenCalledWith("o1", {
      username: "dev@acme.dev",
      share: "pick",
      projects: ["api"],
      code: "key",
      key: "",
      rule: "always",
    });
  });

  it("says not now", async () => {
    await show(offer({ update: true }));
    expect(document.body.textContent).toContain("Update the saved login for agents");
    await act(async () => button("Not now")?.click());
    expect(mocks.dismiss).toHaveBeenCalledWith("o1");
    expect(document.body.textContent).not.toContain("saved login");
  });
});
