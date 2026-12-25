import { describe, expect, it } from "vitest";
import { cloneInput } from "./cloneInput";

const HTTPS = "https://github.com/acme/storefront.git";

describe("cloneInput", () => {
  it.each([
    [HTTPS, HTTPS],
    [`git clone ${HTTPS}`, HTTPS],
    [`  $ git clone ${HTTPS}\n`, HTTPS],
    [`git clone "${HTTPS}"`, HTTPS],
    [`git clone --depth 1 ${HTTPS} shop`, HTTPS],
    [`git clone ${HTTPS} && cd storefront`, HTTPS],
    [`git clone ${HTTPS}\ncd storefront\nnpm install`, HTTPS],
    ["git clone git@github.com:acme/storefront.git", "git@github.com:acme/storefront.git"],
    ["git clone ssh://git@example.com:2222/team/app.git", "ssh://git@example.com:2222/team/app.git"],
    ["git clone github.com/acme/storefront", "https://github.com/acme/storefront"],
    ["github.com/acme/storefront", "https://github.com/acme/storefront"],
    ["git.example.com:8443/team/app.git", "https://git.example.com:8443/team/app.git"],
    ["git@github.com:acme/storefront.git", "git@github.com:acme/storefront.git"],
  ])("reads %j", (text, url) => {
    expect(cloneInput(text)).toEqual({ url, branch: "" });
  });

  it.each([
    `git clone -b release/2.0 ${HTTPS}`,
    `git clone --branch release/2.0 --single-branch ${HTTPS}`,
    `git clone ${HTTPS} --branch=release/2.0`,
  ])("keeps the branch of %j", (text) => {
    expect(cloneInput(text)).toEqual({ url: HTTPS, branch: "release/2.0" });
  });

  it.each(["", "storefront", "acme/storefront", "git clone", "git clone storefront", "~/code/app.git", "/srv/app.git"])(
    "leaves %j alone",
    (text) => {
      expect(cloneInput(text)).toEqual({ url: text, branch: "" });
    },
  );
});
