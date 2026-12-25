import { describe, expect, it } from "vitest";
import { outputPreview, type HookPlace } from "./hookPreview";

const LINT_STAGED = `[STARTED] eslint --fix
[FAILED] eslint --fix [FAILED]
[FAILED] *.ts — 2 files
✖ eslint --fix:

/repo/src/lib/billing.ts
  12:7   error  'price' is never reassigned. Use 'const' instead  prefer-const
  31:14  error  Unexpected any. Specify a different type          no-explicit-any

/repo/src/lib/error-page.ts
  8:1    error  Missing return type on function                   explicit-return

✖ 3 problems (3 errors, 0 warnings)

husky - pre-commit script failed (code 1)`;

const place = (over: Partial<HookPlace> = {}): HookPlace => ({ root: "/repo", files: [], ...over });
const shown = (output: string, at = place()) =>
  outputPreview(output, at).map(({ text, file }) => (file ? `# ${text}` : text.trim().split(/\s{2,}/)[0]));

describe("outputPreview", () => {
  it("shows each error under its file, without what the headline says", () => {
    expect(shown(LINT_STAGED)).toEqual([
      "# src/lib/billing.ts",
      "12:7",
      "31:14",
      "# src/lib/error-page.ts",
      "8:1",
    ]);
  });

  it("doesn't count file lines toward the six it shows", () => {
    const output = Array.from({ length: 8 }, (_, i) => `/repo/f${i}.ts\n  ${i}:1  error  x`).join("\n\n");
    const preview = outputPreview(output, place());
    expect(preview.filter((line) => !line.file)).toHaveLength(6);
    expect(preview.filter((line) => line.file)).toHaveLength(6);
  });

  it("finds the file inside the project wherever the hook ran", () => {
    const files = ["src/lib/billing.ts"];
    const name = (path: string, at: HookPlace) => shown(`${path}\n  1:1  error  x`, at)[0];
    expect(name("/repo/src/lib/billing.ts", place({ root: "/@peer-a1b2c3d4/repo" }))).toBe("# src/lib/billing.ts");
    expect(name("C:\\repo\\src\\lib\\billing.ts", place({ root: "/@peer-a1b2c3d4C:\\repo" }))).toBe(
      "# src/lib/billing.ts",
    );
    expect(name("/home/dev/app/src/lib/billing.ts", place({ files }))).toBe("# src/lib/billing.ts");
    expect(name("/elsewhere/other.ts", place({ files }))).toBe("# /elsewhere/other.ts");
  });

  it("keeps lines that name their own file as they are", () => {
    const tsc = "src/a.ts(4,7): error TS2322: nope\n\nFound 1 error in src/a.ts:4";
    expect(outputPreview(tsc, place())).toEqual([{ text: "src/a.ts(4,7): error TS2322: nope", file: false }]);
  });

  it("falls back to the last lines, what failed included", () => {
    expect(shown("one\ntwo\nthree")).toEqual(["one", "two", "three"]);
    expect(shown("[STARTED] test\n✖ npm test:\nno luck")).toEqual(["✖ npm test:", "no luck"]);
  });
});
