// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { indexEntry, type IndexEntry } from "./filesFilter";
import { useRankedFiles } from "./useRankedFiles";

const index = ["src/lib/billing.ts", "src/index.ts", "notes/at 12:30"].map((path) => indexEntry(path, false));

function filter(source: IndexEntry[] | null, query: string) {
  let latest!: ReturnType<typeof useRankedFiles>;
  function Probe() {
    latest = useRankedFiles(source, query);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  act(() => root.unmount());
  return { paths: latest.ranked?.entries.map((e) => e.path), place: latest.place };
}

it("finds the file and keeps the line apart", () => {
  for (const query of ["billing.ts:15", "src/lib/billing.ts:15:9"]) {
    const { paths, place } = filter(index, query);
    expect(paths).toEqual(["src/lib/billing.ts"]);
    expect(place?.line).toBe(15);
  }
});

it("prefers a file that has the colon in its name", () => {
  expect(filter(index, "12:30")).toEqual({ paths: ["notes/at 12:30"], place: null });
});

it("waits for the index", () => {
  expect(filter(null, "billing.ts:15").paths).toBeUndefined();
});
