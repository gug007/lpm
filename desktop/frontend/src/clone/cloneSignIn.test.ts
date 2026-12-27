import { describe, expect, it } from "vitest";
import { cloneSignIn } from "./cloneSignIn";

const ASKED =
  "The repository asked for a sign-in, and git can't ask you for one here. Check the URL, then sign in through a Git credential helper or use an SSH URL with a key in ssh-agent.";

describe("cloneSignIn", () => {
  it("offers GitHub's SSH address and sign-in", () => {
    expect(cloneSignIn("https://github.com/acme/billing-core", ASKED)).toEqual({
      kind: "github",
      site: "GitHub",
      ssh: "git@github.com:acme/billing-core.git",
      login: "gh auth login",
    });
  });

  it("offers GitLab's, with its groups", () => {
    expect(cloneSignIn("https://gitlab.com/acme/web/shop.git", "Authentication failed. Check your credentials or SSH key.")).toMatchObject({
      site: "GitLab",
      ssh: "git@gitlab.com:acme/web/shop.git",
      login: "glab auth login",
    });
  });

  it("names a server of one's own", () => {
    expect(cloneSignIn("https://ana@gitlab.acme.dev:8443/web/shop/", ASKED)).toMatchObject({
      site: "gitlab.acme.dev",
      ssh: "git@gitlab.acme.dev:web/shop.git",
      login: "glab auth login --hostname gitlab.acme.dev",
    });
    expect(cloneSignIn("https://github.acme.dev/web/shop", ASKED)?.login).toBe("gh auth login --hostname github.acme.dev");
  });

  it.each([
    ["https://github.com/acme/shop", "Repository not found. Check the URL and your access."],
    ["git@github.com:acme/shop.git", "Authentication failed. Check your credentials or SSH key."],
    ["https://bitbucket.org/acme/shop", ASKED],
  ])("leaves %s with %j as it is", (url, error) => {
    expect(cloneSignIn(url, error)).toBeNull();
  });
});
