import { describe, expect, it } from "vitest";
import { impliedCloneUrl, isCloneUrl, typedClone } from "./typedClone";
import { parseGitRemote } from "./gitRemote";

describe("typedClone", () => {
  it.each([
    ["acme/storefront", "https://github.com/acme/storefront"],
    ["  acme/storefront.js ", "https://github.com/acme/storefront.js"],
    ["Acme-Inc/my_repo", "https://github.com/Acme-Inc/my_repo"],
    ["github.com/acme/storefront", "https://github.com/acme/storefront"],
    ["https://gitlab.com/acme/storefront", "https://gitlab.com/acme/storefront"],
    ["git clone git@github.com:acme/storefront.git", "git@github.com:acme/storefront.git"],
  ])("reads %j", (text, url) => {
    expect(typedClone(text).url).toBe(url);
    expect(isCloneUrl(url)).toBe(true);
  });

  it.each(["", "storefront", "~/code/app", "/srv/app.git", "acme/", "acme/..", "acme/shop/web", "my repo/web", "git clone storefront"])(
    "has no address for %j",
    (text) => {
      expect(isCloneUrl(typedClone(text).url)).toBe(false);
      expect(impliedCloneUrl(text)).toBe("");
    },
  );

  it("refuses what the desktop refuses", () => {
    expect(isCloneUrl("https://github.com/acme/$(shop)")).toBe(false);
    expect(isCloneUrl("file:///srv/app.git")).toBe(false);
  });

  it("names the address only when the text doesn't", () => {
    expect(impliedCloneUrl("acme/storefront")).toBe("https://github.com/acme/storefront");
    expect(impliedCloneUrl("git clone https://github.com/acme/shop.git")).toBe("https://github.com/acme/shop.git");
    expect(impliedCloneUrl("https://github.com/acme/shop.git")).toBe("");
  });

  it("leaves a copied owner/repo out of the clipboard offer", () => {
    expect(parseGitRemote("acme/storefront")).toBeNull();
  });
});
