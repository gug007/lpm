// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignInLogin, SignInRequest } from "../signin";

const reveal = vi.hoisted(() => vi.fn((..._args: unknown[]) => Promise.resolve("main")));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../bridge/commands", () => ({}));
vi.mock("../revealTerminal", () => ({ revealTerminal: reveal }));

import { useTerminalTitles } from "../store/terminalTitles";
import { SignInRequestCard } from "./SignInRequestCard";

const login = (over: Partial<SignInLogin> = {}): SignInLogin => ({
  id: "dev",
  username: "dev@acme.dev",
  rule: "ask",
  code: "none",
  shared: false,
  owner: "",
  lastUsed: 0,
  canFill: true,
  wrongPassword: false,
  sensitive: false,
  keptOn: "",
  via: "",
  ...over,
});

const request = (over: Partial<SignInRequest> = {}): SignInRequest => ({
  id: "s1",
  agent: "Claude",
  pane: "pty-1",
  project: "saas-app",
  site: "linear.app",
  url: "https://linear.app/login",
  address: "linear.app/login",
  reason: "Read ACME-142",
  browser: "lpm",
  stage: "asking",
  login: login(),
  accounts: [],
  note: "",
  refusedCodes: 0,
  canCancel: false,
  turnedAway: false,
  canNever: true,
  machine: "",
  signInThere: false,
  ...over,
});

const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);

let container: HTMLDivElement;
let root: Root;
const answer = vi.fn((..._args: unknown[]) => Promise.resolve());
const myChrome = vi.fn(() => Promise.resolve());

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  [answer, myChrome, reveal].forEach((mock) => mock.mockClear());
  useTerminalTitles.setState({ byProject: {} });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (req: SignInRequest) =>
  act(async () =>
    root.render(<SignInRequestCard request={req} waiting={0} onAnswer={answer} onMyChrome={myChrome} />),
  );
const text = () => document.body.textContent ?? "";
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(label));
const press = (label: string) => act(async () => button(label)?.click());
const labelled = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const field = () => document.querySelector<HTMLInputElement>('input[aria-label="New password"]');
const type = (value: string) =>
  act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    set.call(field(), value);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("the agent that asks", () => {
  it("goes to its tab, named after the project, with the card left as it was", async () => {
    useTerminalTitles.setState({ byProject: { "saas-app": { "pty-1": "Fix checkout" } } });
    await show(request());
    expect(text()).toContain("saas-app › Fix checkout · agent browser");
    await act(async () => document.querySelector<HTMLButtonElement>('[role="switch"]')?.click());
    await press("Show agent");
    expect(reveal).toHaveBeenCalledWith("saas-app", "pty-1");
    expect(answer).not.toHaveBeenCalled();
    expect(document.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("true");
  });

  it("leaves out a tab that is only called after its agent", async () => {
    useTerminalTitles.setState({ byProject: { "saas-app": { "pty-1": "Claude" } } });
    await show(request());
    expect(text()).toContain("saas-app · agent browser");
  });

  it("offers no way there when lpm couldn't tell which tab asked", async () => {
    await show(request({ pane: "" }));
    expect(button("Show agent")).toBeUndefined();
  });
});

describe("the account", () => {
  const dev = login({ lastUsed: now() - DAY });
  const qa = login({ id: "qa", username: "qa-tester@acme.dev", rule: "touchId", lastUsed: now() - 3 * DAY });
  const docs = login({ id: "docs", username: "ops@acme.dev", shared: true, owner: "docs" });

  it("is a plain name with one saved login", async () => {
    await show(request());
    expect(labelled("Account: dev@acme.dev")).toBeNull();
    await press("Allow");
    expect(answer).toHaveBeenCalledWith("allow", { always: false });
  });

  it("is a menu of every login the project may use, whose own rule Allow follows", async () => {
    await show(request({ login: dev, accounts: [dev, qa, docs] }));
    await act(async () => document.querySelector<HTMLButtonElement>('[role="switch"]')?.click());
    await act(async () => labelled("Account: dev@acme.dev")?.click());
    const rows = [...document.querySelectorAll('[role="menuitemradio"]')];
    expect(rows.map((r) => r.textContent)).toEqual([
      "dev@acme.devsaas-app’s login · used 1d ago",
      "qa-tester@acme.devsaas-app’s login · used 3d ago",
      "ops@acme.devShared by docs",
    ]);
    expect(rows.map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
    await press("qa-tester@acme.dev");
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.querySelector('[role="switch"]'), "a Touch ID login").toBeNull();
    await press("Allow with Touch ID");
    expect(answer).toHaveBeenCalledWith("allow", { always: false, login: "qa" });
  });
});

describe("a password the site refused", () => {
  const refused = login({ canFill: false, wrongPassword: true });
  const note = "linear.app didn’t take the saved password. It may have changed.";

  it("is fixed on the card, and tried again", async () => {
    await show(request({ login: refused, note }));
    expect(text()).toContain(note);
    expect(document.querySelector('[role="switch"]')).toBeNull();
    expect(button("I’ll sign in myself")).toBeDefined();
    expect(button("Save and try again")?.disabled).toBe(true);
    await type("n3w-pass");
    await press("Save and try again");
    expect(answer).toHaveBeenCalledWith("password", { password: "n3w-pass" });

    await show(request({ login: refused, note: "linear.app didn’t take that password either." }));
    expect(text()).toContain("linear.app didn’t take that password either.");
    expect(field()?.value).toBe("");
  });

  it("goes with Enter, and only once something is typed", async () => {
    await show(request({ login: refused, note }));
    const enter = () =>
      act(async () => {
        field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      });
    await enter();
    expect(answer).not.toHaveBeenCalled();
    await type("n3w-pass");
    await enter();
    expect(answer).toHaveBeenCalledWith("password", { password: "n3w-pass" });
  });

  it("isn't asked for when lpm failed for another reason", async () => {
    await show(request({ login: login({ canFill: false }), note: "lpm couldn't sign in by itself: a captcha." }));
    expect(field()).toBeNull();
    expect(button("Save and try again")).toBeUndefined();
  });

  it("leaves the project's other accounts to pick, without that login's note", async () => {
    const qa = login({ id: "qa", username: "qa@acme.dev" });
    await show(request({ login: refused, accounts: [refused, qa], note }));
    await act(async () => labelled("Account: dev@acme.dev")?.click());
    await press("qa@acme.dev");
    expect(text()).not.toContain(note);
    expect(field()).toBeNull();
    await press("Allow");
    expect(answer).toHaveBeenCalledWith("allow", { always: false, login: "qa" });
  });
});

describe("a site that turns the agent browser away", () => {
  it("offers the person's own Chrome, saying what agents can do there", async () => {
    await show(request({ turnedAway: true, login: login({ canFill: false }) }));
    expect(text()).toContain("In My Chrome, saas-app’s agents act as you, in a window of their own.");
    expect(button("I’ll sign in myself")).toBeDefined();
    await press("Use My Chrome");
    expect(myChrome).toHaveBeenCalledTimes(1);
    expect(answer).not.toHaveBeenCalled();
  });

  it("doesn't otherwise", async () => {
    await show(request({ login: login({ canFill: false }) }));
    expect(button("Use My Chrome")).toBeUndefined();
  });
});

describe("Deny", () => {
  it("denies once, or for good from its menu", async () => {
    await show(request({ site: "billing.stripe.com" }));
    await press("Deny");
    expect(answer).toHaveBeenLastCalledWith("deny", undefined);
    await act(async () => labelled("More ways to deny")?.click());
    expect(text()).toContain("Lift it any time in Browser & sign-ins");
    await press("Deny this time");
    expect(answer).toHaveBeenLastCalledWith("deny", undefined);
    await act(async () => labelled("More ways to deny")?.click());
    await press("Never for billing.stripe.com");
    expect(answer).toHaveBeenLastCalledWith("never", undefined);
  });

  it("has no menu for a computer whose lpm doesn't know Never", async () => {
    await show(request({ canNever: false }));
    expect(button("Deny")).toBeDefined();
    expect(labelled("More ways to deny")).toBeNull();
  });
});
