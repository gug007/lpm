import { describe, expect, it } from "vitest";
import { ensureLang } from "./highlight";

describe("ensureLang", () => {
  it("resolves false for a fence language Shiki doesn't bundle", async () => {
    await expect(ensureLang("figure")).resolves.toBe(false);
  });

  it("loads a bundled language", async () => {
    await expect(ensureLang("bash")).resolves.toBe(true);
  });
});
