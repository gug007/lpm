import { describe, expect, it } from "vitest";
import { webServices } from "./browserServices";

describe("webServices", () => {
  it("lists each page a running service has, and no database", () => {
    expect(
      webServices([
        { name: "postgres", ports: [5432] },
        { name: "web", ports: [3000, 24678] },
        { name: "api", ports: [3001], exited: true },
        { name: "worker" },
      ]),
    ).toEqual([
      { name: "web", port: 3000 },
      { name: "web", port: 24678 },
    ]);
  });

  it("is empty for a project that runs nothing but databases", () => {
    expect(webServices([{ name: "postgres", ports: [5432] }, { name: "redis", ports: [6379] }])).toEqual([]);
  });
});
