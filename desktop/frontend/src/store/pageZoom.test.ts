// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../peer/projectPorts", () => ({
  ownPageUrl: (project: string, url: string) => (project === "far" ? url.replace(":51234", ":3000") : url),
}));

import { steppedZoom, usePageZoom, zoomSite } from "./pageZoom";

beforeEach(() => {
  localStorage.clear();
  usePageZoom.setState({ levels: {} });
});

describe("a page's zoom", () => {
  it("goes a step at a time and stops at the ends", () => {
    expect(steppedZoom(1, 1)).toBe(1.1);
    expect(steppedZoom(1, -1)).toBe(0.9);
    expect(steppedZoom(3, 1)).toBe(3);
    expect(steppedZoom(0.5, -1)).toBe(0.5);
    expect(steppedZoom(2, 0)).toBe(1);
  });

  it("is kept by site, and not at all at 100%", () => {
    const { step } = usePageZoom.getState();
    step("localhost:3000", 1);
    step("example.com", -1);
    expect(JSON.parse(localStorage.getItem("lpm:pageZoom")!)).toEqual({ "localhost:3000": 1.1, "example.com": 0.9 });
    step("localhost:3000", 0);
    expect(usePageZoom.getState().levels).toEqual({ "example.com": 0.9 });
  });

  it("knows a site by its address, whatever tunnel leads to it", () => {
    expect(zoomSite("shop", "http://localhost:3000/cart?a=1")).toBe("localhost:3000");
    expect(zoomSite("far", "http://localhost:51234/")).toBe("localhost:3000");
    expect(zoomSite("shop", "")).toBe("");
  });
});
