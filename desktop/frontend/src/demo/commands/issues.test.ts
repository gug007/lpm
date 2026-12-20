import { describe, expect, it } from "vitest";
import { issueBranch } from "./issues";

describe("issueBranch", () => {
  it("names a branch as issue_branch.rs does, accents off", () => {
    expect(issueBranch({ number: 5, title: "Résumé upload fails" })).toBe("5-resume-upload-fails");
    expect(issueBranch({ number: 6, title: "Re\u0301sume\u0301 straße" })).toBe("6-resume-strasse");
    expect(issueBranch({ number: 7, title: "Ångström Łódź Œuvre" })).toBe("7-angstrom-lodz-oeuvre");
  });
});
