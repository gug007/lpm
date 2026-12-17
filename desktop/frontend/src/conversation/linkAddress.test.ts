import { expect, it } from "vitest";
import { linkAddress } from "./linkAddress";

it("keeps the brackets an address opened itself", () => {
  expect(linkAddress("https://en.wikipedia.org/wiki/Mercury_(planet)")).toBe("https://en.wikipedia.org/wiki/Mercury_(planet)");
  expect(linkAddress("http://localhost:3000/items/[id]")).toBe("http://localhost:3000/items/[id]");
});

it("leaves out what closes the words around it", () => {
  expect(linkAddress("https://lpm.cx).")).toBe("https://lpm.cx");
  expect(linkAddress("https://en.wikipedia.org/wiki/Mercury_(planet)).")).toBe("https://en.wikipedia.org/wiki/Mercury_(planet)");
  expect(linkAddress("https://lpm.cx**")).toBe("https://lpm.cx");
  expect(linkAddress("https://lpm.cx/docs?")).toBe("https://lpm.cx/docs");
});
