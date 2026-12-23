// @vitest-environment happy-dom
import { beforeEach, expect, it } from "vitest";
import { usePullViewed, viewedFiles } from "./pullViewed";
import type { PullChanges } from "../pulls";

const URL = "https://github.com/acme/shop/pull/61";
const pull = (head: string, a: string, b?: string): PullChanges => ({
  base: "main",
  head,
  files: [
    { path: "a.ts", status: "modified", contents: a },
    { path: "b.ts", status: "modified", contents: b },
  ],
});
const seen = (changes: PullChanges) => {
  const { viewed, changed } = viewedFiles(changes, usePullViewed.getState().pulls[URL]?.ticks ?? {});
  return { viewed: [...viewed], changed: [...changed] };
};
const tick = (changes: PullChanges, i: number) => usePullViewed.getState().toggle(URL, changes.files[i], changes.head);

beforeEach(() => {
  localStorage.clear();
  usePullViewed.setState({ pulls: {} });
});

it("keeps a tick through new commits until that file changes", () => {
  const one = pull("one", "0:1", "0:2");
  tick(one, 0);
  tick(one, 1);
  expect(seen(one)).toEqual({ viewed: ["a.ts", "b.ts"], changed: [] });
  const two = pull("two", "0:1", "0:3");
  expect(seen(two)).toEqual({ viewed: ["a.ts"], changed: ["b.ts"] });
  tick(two, 1);
  expect(seen(two).viewed).toEqual(["a.ts", "b.ts"]);
  tick(two, 0);
  tick(two, 1);
  expect(usePullViewed.getState().pulls).toEqual({});
  expect(JSON.parse(localStorage.getItem("lpm-pull-viewed")!)).toEqual({});
});

it("goes by the commit where the computer doesn't say what a file holds", () => {
  const one = pull("one", "0:1");
  tick(one, 1);
  expect(seen(one).viewed).toEqual(["b.ts"]);
  expect(seen(pull("two", "0:1"))).toEqual({ viewed: [], changed: ["b.ts"] });
});
