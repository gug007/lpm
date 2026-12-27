import { expect, it } from "vitest";
import type { HistoryCommit } from "./gitHistory";
import { commitMatches, searchResults } from "./historySearch";

const commit = (hash: string, subject: string, extra: Partial<HistoryCommit> = {}) =>
  ({ hash, subject, body: "", author: "Dana Reyes", email: "dana@example.com", ...extra }) as HistoryCommit;

it("matches the message, the author and the start of the hash, whatever the case", () => {
  const c = commit("1d22b8dffff", "Keep the login redirect", { body: "Reported by support." });
  for (const query of ["LOGIN", "redirect keep", "support", "dana reyes", "DANA@", "1d22", " 1D22B8D "]) {
    expect(commitMatches(c, query), query).toBe(true);
  }
  for (const query of ["logout", "login logout", "1d2", "b8df", "reyes dana"]) {
    expect(commitMatches(c, query), query).toBe(false);
  }
});

it("keeps the history's order, and adds the older commits Git found", () => {
  const loaded = [commit("a1", "Login page"), commit("b2", "Docs"), commit("c3", "Plans")];
  const found = [commit("c3", "Plans"), commit("d4", "Old login")];
  expect(searchResults(loaded, "login", found).map((c) => c.hash)).toEqual(["a1", "c3", "d4"]);
});
