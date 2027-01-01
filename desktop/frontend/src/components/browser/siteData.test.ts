import { expect, it } from "vitest";
import { clearNote } from "./siteData";

it("says what clearing does, and who shares it on this computer", () => {
  expect(clearNote("https://app.acme.example/cart").text).toBe("Signs you out and loads the page again.");
  expect(clearNote("http://localhost:3000/cart").text).toMatch(/All ports of localhost share it\.$/);
  expect(clearNote("http://127.0.0.1:8080/").text).toContain("All ports of 127.0.0.1");
  expect(clearNote("lpm-preview://localhost/a.html")).toEqual({
    can: false,
    text: "The web view can't clear this page's data alone.",
  });
});
