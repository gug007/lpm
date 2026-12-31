// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignInOffer } from "../signin";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";

const mocks = vi.hoisted(() => ({
  offers: [] as SignInOffer[],
  save: vi.fn((..._args: unknown[]) => Promise.resolve()),
  dismiss: vi.fn((..._args: unknown[]) => Promise.resolve()),
}));

vi.mock("../../bridge/commands", () => ({
  SignInOffers: vi.fn(() => Promise.resolve(mocks.offers)),
  SignInSave: mocks.save,
  SignInDismiss: mocks.dismiss,
  LoginCode: vi.fn(() => Promise.resolve({ code: "492018", left: 21 })),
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
  useAppStore.setState({ projects: [] });
});

function button(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(label));
}

// A segment of the open row's choice, or a project to share with.
function segment(label: string): HTMLButtonElement {
  return [...document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find((b) =>
    b.textContent?.startsWith(label),
  )!;
}

async function change(setting: string) {
  await act(async () => document.querySelector<HTMLButtonElement>(`button[aria-label="Change ${setting}"]`)!.click());
}

async function click(el: HTMLElement | undefined) {
  await act(async () => el?.click());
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
    expect(text).toContain("Which projectsOnly storefront");
    expect(text).toContain("When an agent needs itAsk me each time");
    expect(text).toContain("Two-factor codeNone");
    await change("Username and password");
    expect(document.body.textContent).toContain("The password is the one you just signed in with.");
    await click(button("Save login"));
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
    await change("Which projects");
    await click(segment("storefront + picked"));
    expect(button("Save login")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("pick at least one");
    await click(segment("api"));
    expect(document.body.textContent).toContain("Which projectsstorefront, api");
    await change("Two-factor code");
    await click(segment("Authenticator key"));
    expect(button("Save login")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("Authenticator key · paste its setup key");
    await type(document.querySelector<HTMLInputElement>('input[aria-label="Authenticator setup key"]')!, " JBSWY3DPEHPK3PXP ");
    await change("When an agent needs it");
    await click(segment("Always"));
    await click(button("Save login"));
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
    expect(document.body.textContent).toContain("Ask with Touch ID · suggested: it reaches email or money");
    await change("When an agent needs it");
    expect(segment("Touch ID").getAttribute("aria-pressed")).toBe("true");
    expect(document.body.textContent).not.toContain("reach your email");
    await click(segment("Always"));
    expect(document.body.textContent).toContain("This account can reach your email, money or other accounts.");
  });

  it("keeps no two-factor choice when the person always signs in themselves, and has no Touch ID without it", async () => {
    await show(offer({ touchId: false }));
    await change("Two-factor code");
    await click(segment("Authenticator key"));
    await change("When an agent needs it");
    expect(segment("Touch ID")).toBeUndefined();
    await click(segment("I sign in"));
    expect(document.body.textContent).not.toContain("Two-factor code");
    await click(button("Save login"));
    expect(mocks.save).toHaveBeenCalledWith("o1", expect.objectContaining({ code: "none", key: "", rule: "self" }));
  });

  it("starts an update on the saved login's sharing and code, and keeps its authenticator key", async () => {
    await show(
      offer({ update: true, rule: "always", share: "pick", sharedWith: ["api"], code: "key", hasKey: true }),
    );
    expect(document.body.textContent).toContain("Which projectsstorefront, api");
    expect(document.body.textContent).toContain("Authenticator key · saved key kept");
    await change("Two-factor code");
    expect(document.querySelector<HTMLInputElement>('input[aria-label="Authenticator setup key"]')?.placeholder).toBe(
      "Saved key kept · paste a new one to replace it",
    );
    await click(button("Update login"));
    expect(mocks.save).toHaveBeenCalledWith("o1", {
      username: "dev@acme.dev",
      share: "pick",
      projects: ["api"],
      code: "key",
      key: "",
      rule: "always",
    });
  });

  it("warns before an update deletes the saved authenticator key", async () => {
    await show(offer({ update: true, code: "key", hasKey: true }));
    expect(document.body.textContent).not.toContain("Saving deletes");
    await change("Two-factor code");
    await click(segment("None"));
    expect(document.body.textContent).toContain("Saving deletes the authenticator key lpm keeps for this login.");
    await change("Username and password");
    const username = document.querySelector<HTMLInputElement>('input[aria-label="Username"]')!;
    await type(username, "ops@acme.dev");
    expect(document.body.textContent).not.toContain("Saving deletes");
    await type(username, "dev@acme.dev");
    await change("When an agent needs it");
    await click(segment("I sign in"));
    expect(document.body.textContent).toContain("Saving deletes the password and authenticator key lpm keeps for this login.");
  });

  it("opens the username for a sign-in lpm saw no username in", async () => {
    await show(offer({ username: "" }));
    expect(button("Save login")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("Type the username");
    await type(document.querySelector<HTMLInputElement>('input[aria-label="Username"]')!, "ops@acme.dev");
    await click(button("Save login"));
    expect(mocks.save).toHaveBeenCalledWith("o1", expect.objectContaining({ username: "ops@acme.dev" }));
  });

  it("names a labelled duplicate and the projects it can share with as the sidebar does", async () => {
    useAppStore.setState({
      projects: [
        { name: "lpm", label: "LPM" },
        { name: "lpm-ZsAPOC", label: "lpm-issue", parentName: "lpm" },
        { name: "docs", label: "Docs" },
      ] as ProjectInfo[],
    });
    await show(offer({ project: "lpm-ZsAPOC", projects: ["docs", "lpm"] }));
    expect(document.body.textContent).toContain("lpm-issue · you signed in to auth.acme.dev");
    expect(document.body.textContent).toContain("Which projectsOnly lpm-issue");
    await change("Which projects");
    await click(segment("lpm-issue + picked"));
    await click(segment("Docs"));
    expect(document.body.textContent).toContain("Which projectslpm-issue, Docs");
    expect(document.body.textContent).not.toContain("ZsAPOC");
    await click(button("Save login"));
    expect(mocks.save).toHaveBeenCalledWith("o1", expect.objectContaining({ share: "pick", projects: ["docs"] }));
  });

  it("says not now", async () => {
    await show(offer({ update: true }));
    expect(document.body.textContent).toContain("Update the saved login for agents");
    await act(async () => button("Not now")?.click());
    expect(mocks.dismiss).toHaveBeenCalledWith("o1");
    expect(document.body.textContent).not.toContain("saved login");
  });
});
