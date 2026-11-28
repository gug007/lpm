import { describe, expect, it } from "vitest";
import { normalizeStatuses, sameLoginOf } from "./accounts";

describe("normalizeStatuses", () => {
  it("keeps which earlier profile holds the same login", () => {
    const out = normalizeStatuses({
      statuses: [
        { id: "default", signedIn: true, email: "main" },
        { id: "second", signedIn: true, email: "main", sameAs: "default" },
      ],
    });
    expect(out.second.sameAs).toBe("default");
    expect(out.default.sameAs).toBeUndefined();
  });
});

describe("sameLoginOf", () => {
  const statuses = normalizeStatuses({
    statuses: [
      { id: "default", signedIn: true, email: "main" },
      { id: "second", signedIn: true, email: "main", sameAs: "default" },
      { id: "third", signedIn: true, email: "other" },
    ],
  });

  it("names the other profile holding the login, from either side", () => {
    expect(sameLoginOf("second", statuses)).toBe("default");
    expect(sameLoginOf("default", statuses)).toBe("second");
    expect(sameLoginOf("third", statuses)).toBeUndefined();
    expect(sameLoginOf("missing", statuses)).toBeUndefined();
  });
});
