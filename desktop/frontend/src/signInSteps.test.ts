import { describe, expect, it } from "vitest";
import type { SignInLogin, SignInRequest } from "./signin";
import { signInSteps } from "./signInSteps";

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

const request = (over: Partial<SignInRequest> = {}): SignInRequest => ({
  id: "s1",
  agent: "Codex",
  pane: "",
  project: "storefront",
  site: "console.acme.dev",
  url: "",
  address: "",
  reason: "",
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

describe("signInSteps", () => {
  it("has lpm type a saved login in, with the code ahead when the person gives it", () => {
    expect(signInSteps(request({ login: login({ code: "ask" }) }))).toEqual({
      labels: ["Asked", "lpm types it in", "Code", "Signed in"],
      at: 0,
    });
    expect(signInSteps(request({ login: login({ code: "key" }) }))?.labels).toEqual([
      "Asked",
      "lpm types it in",
      "Signed in",
    ]);
  });

  it("has the person sign in when there's no login lpm may fill", () => {
    const self = ["Asked", "You sign in", "Signed in"];
    expect(signInSteps(request({ login: login({ rule: "self" }) }))?.labels).toEqual(self);
    expect(signInSteps(request({ login: login({ canFill: false }) }))?.labels).toEqual(self);
    expect(signInSteps(request({ stage: "signingIn" }))).toEqual({ labels: self, at: 1 });
  });

  it("puts the code or approval the site asks for after the typing", () => {
    expect(signInSteps(request({ stage: "code", login: login() }))).toEqual({
      labels: ["Asked", "lpm types it in", "Code", "Signed in"],
      at: 2,
    });
    expect(signInSteps(request({ stage: "approving", login: login() }))).toEqual({
      labels: ["Asked", "lpm types it in", "Approve", "Signed in"],
      at: 2,
    });
  });

  it("has no way for a paired server's site with no login, but one on a paired Mac", () => {
    expect(signInSteps(request({ machine: "build-box" }))).toBeNull();
    expect(signInSteps(request({ machine: "Studio", signInThere: true }))?.labels).toEqual([
      "Asked",
      "You sign in",
      "Signed in",
    ]);
  });
});
