import { describe, expect, it } from "vitest";
import { groupAnnounced, groupCommits, groupMove } from "./autoPullGroups";
import type { Announced } from "./autoPullRun";

const item = (name: string, copyOf?: string, pulled: Partial<Announced["pulled"]> = {}): Announced => ({
  root: `/p/${name}`,
  project: name,
  name,
  copyOf,
  pulled: { branch: "dev", count: 21, from: "7794b51", to: "0a3526b", at: 1, ...pulled },
});

describe("groupAnnounced", () => {
  it("names a pull by the project its copies come from", () => {
    const names = (items: Announced[]) => groupAnnounced(items).map((g) => g.name);
    expect(names([item("web")])).toEqual(["web"]);
    expect(names([item("web"), item("web-2", "web")])).toEqual(["web and 1 copy"]);
    expect(names([item("web-2", "web"), item("web-3", "web")])).toEqual(["2 copies of web"]);
    expect(names([item("web"), item("web-old")])).toEqual(["web and 1 more"]);
  });

  it("keeps pulls to different commits apart", () => {
    const groups = groupAnnounced([item("web"), item("api", undefined, { to: "1111111" }), item("web-2", "web")]);
    expect(groups.map((g) => g.items.map((i) => i.name))).toEqual([["web", "web-2"], ["api"]]);
  });

  it("gives a range when the copies stood at different commits", () => {
    const [same] = groupAnnounced([item("web"), item("web-2", "web")]);
    expect(groupCommits(same).text).toBe("21 commits");
    expect(groupMove(same)).toBe("7794b51 → 0a3526b");

    const [mixed] = groupAnnounced([item("web"), item("web-2", "web", { count: 3, from: "ccccccc" })]);
    expect(groupCommits(mixed)).toEqual({ text: "3–21 commits", most: 21 });
    expect(groupMove(mixed)).toBe("now at 0a3526b");
  });
});
