// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THIS_COMPUTER, type SignInLogin, type SignInRequest } from "../signin";

const mocks = vi.hoisted(() => ({
  requests: [] as SignInRequest[],
  answer: vi.fn((..._args: unknown[]) => Promise.resolve()),
  changed: () => {},
  myChrome: vi.fn((_id: string) => Promise.resolve(true)),
}));

vi.mock("../../bridge/commands", () => ({
  SignInRequests: vi.fn(() => Promise.resolve(mocks.requests)),
  SignInAnswer: mocks.answer,
  SignInMyChrome: mocks.myChrome,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_event: string, changed: () => void) => {
    mocks.changed = changed;
    return () => {};
  },
}));

import { useAppStore } from "../store/app";
import { useChromeSetup } from "../store/chromeSetup";
import { SignInApproval } from "./SignInApproval";

const request = (over: Partial<SignInRequest> = {}): SignInRequest => ({
  id: "s1",
  agent: "Codex",
  pane: "",
  project: "storefront",
  site: "console.acme.dev",
  url: "https://console.acme.dev",
  address: "console.acme.dev",
  reason: "Publish the 2.4 release notes",
  browser: "lpm",
  stage: "asking",
  login: null,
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

const login = (over: Partial<SignInLogin> = {}): SignInLogin => ({
  id: "l1",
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

// The answer sent, without the options left out.
function answered() {
  const call = [...(mocks.answer.mock.calls.at(-1) ?? [])];
  while (call.length > 2 && call.at(-1) === undefined) call.pop();
  return call;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.answer.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// The track's steps, the one it's on in brackets.
function track() {
  return [...document.querySelectorAll('[aria-label="Sign-in progress"] li')].map((li) => {
    const label = li.textContent?.replace(", done", "") ?? "";
    return li.getAttribute("aria-current") === "step" ? `[${label}]` : label;
  });
}

function button(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find((b) =>
    b.textContent?.trim().startsWith(label),
  );
}

const codeField = () =>
  document.querySelector<HTMLInputElement>('input[autocomplete="one-time-code"]')!;

async function type(code: string) {
  await act(async () => {
    const input = codeField();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    set.call(input, code);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function show(req: SignInRequest) {
  mocks.requests = [req];
  await act(async () => {
    root.render(<SignInApproval />);
  });
  await act(async () => mocks.changed());
}

describe("SignInApproval", () => {
  it("names the site, the agent and why, and opens the site for the person", async () => {
    await show(request());
    const text = document.body.textContent ?? "";
    expect(text).toContain("Codex wants to sign in to console.acme.dev");
    expect(text).toContain("storefront · agent browser");
    expect(text).toContain("“Publish the 2.4 release notes”— Codex");
    expect(track()).toEqual(["[Asked]", "You sign in", "Signed in"]);
    expect(text).toContain("Publish the 2.4 release notes");
    expect(text).toContain("Codex only hears whether you did.");
    await act(async () => button("I’ll sign in myself")?.click());
    expect(answered()).toEqual(["s1", "self"]);
  });

  it("denies", async () => {
    await show(request({ agent: "", reason: "" }));
    const text = document.body.textContent ?? "";
    expect(text).toContain("An agent wants to sign in to console.acme.dev");
    expect(text).not.toContain("— An agent");
    await act(async () => button("Deny")?.click());
    expect(answered()).toEqual(["s1", "deny"]);
  });

  it("waits for Done while the person signs in, in their own Chrome", async () => {
    await show(request({ stage: "signingIn", browser: "my-chrome" }));
    const text = document.body.textContent ?? "";
    expect(text).toContain("Signing in to console.acme.dev");
    expect(text).toContain(
      "Sign in to console.acme.dev in your Chrome, then press Done. Codex waits until then.",
    );
    expect(button("Deny")).toBeUndefined();
    await act(async () => button("Done")?.click());
    expect(answered()).toEqual(["s1", "done"]);
  });

  it("cancels signing in", async () => {
    await show(request({ stage: "signingIn" }));
    await act(async () => button("Cancel")?.click());
    expect(answered()).toEqual(["s1", "cancel"]);
  });

  it("has lpm type a saved login in, and can make it Always", async () => {
    await show(request({ login: login({ code: "key" }) }));
    const text = document.body.textContent ?? "";
    expect(text).toContain("dev@acme.dev");
    expect(text).toContain(
      `Saved login · ${THIS_COMPUTER} + authenticator code`,
    );
    expect(text).toContain(
      "lpm types the password itself. Codex only hears “signed in” or “denied”.",
    );
    expect(button("I’ll sign in myself")).toBeDefined();
    expect(track()).toEqual(["[Asked]", "lpm types it in", "Signed in"]);
    await act(async () => button("Allow")?.click());
    expect(answered()).toEqual(["s1", "allow", { always: false }]);
    const always = document.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(always?.getAttribute("aria-checked")).toBe("false");
    await act(async () => always?.click());
    await act(async () => button("Allow")?.click());
    expect(answered()).toEqual(["s1", "allow", { always: true }]);
  });

  it("warns before Always on an account that reaches email or money", async () => {
    await show(request({ login: login({ sensitive: true }) }));
    expect(document.body.textContent).toContain("Email or money");
    expect(document.body.textContent).not.toContain("reach your email");
    await act(async () =>
      document.querySelector<HTMLButtonElement>('[role="switch"]')?.click(),
    );
    expect(document.body.textContent).toContain(
      "This account can reach your email, money or other accounts.",
    );
  });

  it("asks for Touch ID, and offers no Always, for a Touch ID login", async () => {
    await show(request({ login: login({ rule: "touchId", shared: true }) }));
    expect(document.body.textContent).toContain(
      `Shared login · ${THIS_COMPUTER}`,
    );
    expect(document.querySelector('[role="switch"]')).toBeNull();
    await act(async () => button("Allow with Touch ID")?.click());
    expect(answered()).toEqual(["s1", "allow", { always: false }]);
  });

  it("says why lpm couldn't sign in, and leaves the person to do it", async () => {
    const note =
      "lpm couldn't sign in by itself: the site didn't take the password; it may have changed.";
    await show(request({ login: login({ canFill: false }), note }));
    expect(document.body.textContent).toContain(note);
    expect(button("Allow")).toBeUndefined();
    await act(async () => button("I’ll sign in myself")?.click());
    expect(answered()).toEqual(["s1", "self"]);
  });

  it("shows the page the agent means to open beside its reason", async () => {
    const address = "github.com/acme/saas-app/settings/secrets/actions";
    await show(request({ site: "github.com", address }));
    expect(document.querySelector("figure")?.textContent).toBe(
      `“Publish the 2.4 release notes”— Codex, to open ${address}`,
    );
    await show(request({ site: "github.com", address, reason: "" }));
    expect(document.querySelector("figure")?.textContent).toBe(`To open ${address}`);
    await show(request({ site: "github.com", address: "github.com", reason: "" }));
    expect(document.querySelector("figure")).toBeNull();
  });

  it("stops lpm typing the login in while it still can", async () => {
    await show(request({ stage: "filling", canCancel: true, login: login() }));
    await act(async () => button("Cancel")?.click());
    expect(mocks.answer, "the second click of a double-click on Allow").not.toHaveBeenCalled();
    await act(() => new Promise((done) => setTimeout(done, 550)));
    await act(async () => button("Cancel")?.click());
    expect(answered()).toEqual(["s1", "cancel"]);
  });

  it("asks for the newest code once the site refused one, in an empty field", async () => {
    const note = "console.acme.dev didn’t take that code. Type the newest one to try again.";
    await show(request({ stage: "code", login: login({ code: "ask" }) }));
    await type("111111");
    await show(request({ stage: "code", refusedCodes: 1, note, login: login({ code: "ask" }) }));
    expect(document.body.textContent).toContain(note);
    const input = codeField();
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input.getAttribute("aria-describedby") ?? "")?.textContent).toBe(note);
    expect(button("I’ll sign in myself")).toBeDefined();
    expect(button("Cancel")).toBeDefined();
  });

  it("names the provider that asks for the code", async () => {
    await show(request({ stage: "code", login: login({ code: "ask", via: "github.com" }) }));
    expect(document.body.textContent).toContain("github.com asks for a sign-in code");
    expect(document.body.textContent).toContain("Type the code github.com sent you.");
  });

  it("brings the browser back while the person signs in, saying why when it can't", async () => {
    await show(request({ stage: "signingIn", note: "lpm couldn't show the browser: no Chrome found." }));
    expect(document.body.textContent).toContain("no Chrome found.");
    await act(async () => button("Show browser")?.click());
    expect(answered()).toEqual(["s1", "show"]);
    await show(request({ stage: "signingIn", machine: "Studio", signInThere: true }));
    expect(button("Show browser")).toBeUndefined();
  });

  it("shows lpm typing the login in, with nothing to press once it's too late", async () => {
    await show(request({ stage: "filling", login: login() }));
    expect(track()).toEqual(["Asked", "[lpm types it in]", "Signed in"]);
    expect(document.body.textContent).toContain(
      "Signing Codex in to console.acme.dev",
    );
    expect(document.body.textContent).toContain(
      "lpm is typing the saved login in.",
    );
    expect(document.querySelectorAll("button")).toHaveLength(0);
  });

  it("sends the code the site asks for", async () => {
    await show(request({ stage: "code", login: login({ code: "ask" }) }));
    expect(track()).toEqual(["Asked", "lpm types it in", "[Code]", "Signed in"]);
    expect(document.body.textContent).toContain(
      "console.acme.dev asks for a sign-in code",
    );
    expect(button("Continue")?.disabled).toBe(true);
    await type(" 482913 ");
    await act(async () => button("Continue")?.click());
    expect(answered()).toEqual(["s1", "code", { code: "482913" }]);
  });

  it("names the provider a login signs in through", async () => {
    await show(request({ login: login({ via: "accounts.google.com" }) }));
    const text = document.body.textContent ?? "";
    expect(text).toContain(
      `Saved login · ${THIS_COMPUTER} · via accounts.google.com`,
    );
    expect(text).toContain(
      "Always let agents in storefront sign in with this accounts.google.com login, without asking",
    );
  });

  it("waits while the site waits for the person to approve the sign-in", async () => {
    await show(request({ stage: "approving", login: login() }));
    expect(track()).toEqual(["Asked", "lpm types it in", "[Approve]", "Signed in"]);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Approve the sign-in to console.acme.dev");
    expect(text).toContain(
      "console.acme.dev waits for you to approve the sign-in: the prompt it sent your phone, or your security key. Codex waits until then.",
    );
    expect(button("I’ll sign in myself")).toBeDefined();
    await act(async () => button("Cancel")?.click());
    expect(answered()).toEqual(["s1", "cancel"]);
  });

  it("offers a paired server's approval only Cancel", async () => {
    await show(
      request({ machine: "build-box", stage: "approving", login: login() }),
    );
    expect(button("I’ll sign in myself")).toBeUndefined();
    expect(button("Cancel")).toBeDefined();
  });

  it("fills a paired server's agent with a login from here, never asking the person to sign in on it", async () => {
    await show(request({ machine: "build-box", login: login() }));
    const text = document.body.textContent ?? "";
    expect(text).toContain("storefront · build-box");
    expect(text).toContain(
      "lpm sends build-box the password to type in, and nothing else.",
    );
    expect(button("I’ll sign in myself")).toBeUndefined();
    await act(async () => button("Allow")?.click());
    expect(answered()).toEqual(["s1", "allow", { always: false }]);
  });

  it("offers only Deny for a paired server's site with no saved login", async () => {
    await show(
      request({
        machine: "build-box",
        note: "lpm keeps no login for console.acme.dev",
      }),
    );
    expect(document.body.textContent).toContain(
      "lpm keeps no login for console.acme.dev",
    );
    expect(button("I’ll sign in myself")).toBeUndefined();
    expect(button("Allow")).toBeUndefined();
    expect(track()).toEqual([]);
    await act(async () => button("Deny")?.click());
    expect(answered()).toEqual(["s1", "deny"]);
  });

  it("asks a paired server's code here, with no signing in on it", async () => {
    await show(
      request({
        machine: "build-box",
        stage: "code",
        login: login({ code: "ask" }),
      }),
    );
    expect(button("I’ll sign in myself")).toBeUndefined();
    expect(button("Continue")).toBeDefined();
  });

  it("shows a paired Mac's request here, its login kept and typed there", async () => {
    await show(
      request({
        machine: "Studio",
        signInThere: true,
        login: login({ keptOn: "Studio", rule: "touchId" }),
      }),
    );
    const text = document.body.textContent ?? "";
    expect(text).toContain("storefront · Studio");
    expect(text).toContain("Saved login · Studio");
    expect(text).toContain("lpm on Studio types the password itself.");
    expect(button("I’ll sign in myself")).toBeUndefined();
    await act(async () => button("Allow with Touch ID")?.click());
    expect(answered()).toEqual(["s1", "allow", { always: false }]);
  });

  it("points to the paired Mac for signing in yourself", async () => {
    await show(request({ machine: "Studio", signInThere: true }));
    expect(document.body.textContent).toContain(
      "To sign in yourself, answer it on Studio.",
    );
    expect(button("I’ll sign in myself")).toBeUndefined();
    await act(async () => button("Deny")?.click());
    expect(answered()).toEqual(["s1", "deny"]);
  });

  it("waits for Done when someone signs in on the paired Mac", async () => {
    await show(
      request({ machine: "Studio", signInThere: true, stage: "signingIn" }),
    );
    expect(document.body.textContent).toContain(
      "in the agent browser on Studio, then press Done.",
    );
    await act(async () => button("Done")?.click());
    expect(answered()).toEqual(["s1", "done"]);
  });

  it("moves to the person's own Chrome, or shows how to add the extension first", async () => {
    const openPage = vi.fn();
    useAppStore.setState({ openProjectDetailView: openPage });
    useChromeSetup.getState().done();
    await show(request({ turnedAway: true, login: login({ canFill: false }) }));
    await act(async () => button("Use My Chrome")?.click());
    expect(mocks.myChrome).toHaveBeenCalledWith("s1");
    expect(openPage).not.toHaveBeenCalled();

    mocks.myChrome.mockResolvedValueOnce(false);
    await act(async () => button("Use My Chrome")?.click());
    expect(openPage).toHaveBeenCalledWith("storefront", "sites");
    expect(useChromeSetup.getState().project).toBe("storefront");
    expect(button("Use My Chrome"), "the request keeps waiting").toBeDefined();
  });
});
