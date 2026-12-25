import { describe, expect, it } from "vitest";
import { createDiffFailures } from "./diffFailures";
import { createDiffRowsStore } from "./diffPoolRows";

function setup() {
  const store = createDiffRowsStore();
  const failures = createDiffFailures((path, patch) => store.getState().patch(path, patch));
  return { failures, row: (path: string) => store.getState().rows[path] };
}

describe("createDiffFailures", () => {
  it("keeps the reason on the row until a read of it succeeds", () => {
    const { failures, row } = setup();
    failures.fail("a.ts", new Error("git stopped"));
    expect(row("a.ts")).toMatchObject({ failure: "git stopped", retrying: false });
    expect(failures.isWaiting("a.ts")).toBe(true);

    failures.retry("a.ts");
    expect(row("a.ts")).toMatchObject({ failure: "git stopped", retrying: true });
    expect(failures.isWaiting("a.ts")).toBe(false);

    failures.fail("a.ts", "peer not connected");
    expect(row("a.ts")).toMatchObject({ failure: "peer not connected", retrying: false });

    failures.loaded("a.ts");
    expect(row("a.ts").failure).toBeUndefined();
    expect(failures.isWaiting("a.ts")).toBe(false);
  });

  it("says something for a file that no answer named", () => {
    const { failures, row } = setup();
    failures.fail("a.ts", undefined);
    expect(row("a.ts").failure).toBe("Nothing came back for this file");
  });

  it("lets go only of the files that changed, which still say they failed", () => {
    const { failures, row } = setup();
    failures.fail("a.ts", "x");
    failures.fail("b.ts", "x");
    expect(failures.release((path) => path === "a.ts")).toBe(true);
    expect([failures.isWaiting("a.ts"), failures.isWaiting("b.ts")]).toEqual([false, true]);
    expect(row("a.ts").failure).toBe("x");
    expect(failures.release((path) => path === "a.ts")).toBe(false);
  });

  it("forgets a file that left the list, so it is read afresh when it returns", () => {
    const { failures } = setup();
    failures.fail("a.ts", "x");
    failures.fail("b.ts", "x");
    expect(failures.prune(new Set(["b.ts"]))).toEqual(["a.ts"]);
    expect(failures.isWaiting("a.ts")).toBe(false);
    expect(failures.isWaiting("b.ts")).toBe(true);
  });
});
