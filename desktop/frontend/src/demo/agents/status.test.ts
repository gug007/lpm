import { describe, expect, it } from "vitest";
import { showsStatus, statusGroups, statusWindow } from "../../conversation/statusScreen";
import type { LookContext } from "./look";
import { wrap } from "../ansi";
import { createStatus } from "./status";
import { palette } from "./theme";

const plain = (s: string) => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "");

describe("the demo's /status", () => {
  it("draws Claude's Status tab as lpm reads the real one", () => {
    const cwd = "~/Projects/storefront/packages/checkout-service";
    const c: LookContext = { cols: 48, cwd, project: "storefront", model: "Opus 5.5", sessionId: "demo-1", palette: palette() };
    const status = createStatus();
    expect(status.lines(c)).toBeNull();
    status.show();
    const window = statusWindow(["⏺ Done.", ...(status.lines(c) ?? []).map(plain)]);
    expect(window?.end).toBe(true);
    expect(showsStatus(window!)).toBe(true);
    const rows = statusGroups(window!.body, c.cols).flatMap((group) => group.rows);
    expect(rows).toContainEqual({ label: "cwd", value: cwd });
    expect(rows).toContainEqual({ label: "Model", value: "Opus 5.5" });
    expect(status.key({ name: "escape" })).toBe(true);
    expect(status.lines(c)).toBeNull();
    expect(status.key({ name: "escape" })).toBe(false);
  });

  it("wraps as Claude wraps", () => {
    expect(wrap([{ text: "Not set up · /web-setup to connect GitHub" }], 26)).toEqual(["Not set up · /web-setup to", "connect GitHub"]);
    expect(wrap([{ text: "ab abcdefghij" }], 4)).toEqual(["ab", "abcd", "efgh", "ij"]);
  });
});
