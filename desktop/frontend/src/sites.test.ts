import { describe, expect, it } from "vitest";
import {
  activityDays,
  activityLine,
  belongsLabel,
  lastUsed,
  replacedLogin,
  siteAddress,
  siteOfAddress,
  siteProjectKey,
  siteStatus,
  type SiteActivity,
  type SiteRow,
} from "./sites";

const act = (over: Partial<SiteActivity>): SiteActivity => ({
  ts: 0,
  project: "storefront",
  site: "console.acme.dev",
  agent: "Codex",
  result: "signed_in",
  how: "always",
  login: "own",
  ...over,
});

const row = (over: Partial<SiteRow>): SiteRow => ({
  site: "github.com",
  username: "acme-bot",
  loginId: "l1",
  belongs: "own",
  owner: "storefront",
  sharedWith: [],
  mine: true,
  rule: "ask",
  code: "none",
  url: "",
  status: "",
  checked: 0,
  outSince: 0,
  lastAgent: "",
  lastUsed: 0,
  never: false,
  item: "",
  ...over,
});

describe("activity lines", () => {
  it("say who signed in where, with whose login and how it was allowed", () => {
    expect(activityLine(act({}), "storefront")).toBe(
      "Codex signed in to console.acme.dev with storefront's login · Always, no prompt",
    );
    expect(activityLine(act({ agent: "Claude", site: "github.com", how: "phone", login: "shared" }), "storefront")).toBe(
      "Claude signed in to github.com with the shared login · you approved on your phone",
    );
    expect(activityLine(act({ agent: "", how: "self", login: "" }), "storefront")).toBe(
      "An agent signed in to console.acme.dev · you signed in for it",
    );
    expect(activityLine(act({ agent: "", how: "you", login: "own" }), "storefront")).toBe(
      "You signed in to console.acme.dev with storefront's login",
    );
  });

  it("say what was denied, missed or signed out", () => {
    expect(activityLine(act({ site: "stripe.com", result: "denied", how: "mac", login: "" }), "storefront")).toBe(
      "Codex asked for stripe.com · you denied it on this Mac",
    );
    expect(activityLine(act({ result: "timeout", how: "", login: "" }), "storefront")).toBe(
      "Codex asked for console.acme.dev · no one answered",
    );
    expect(activityLine(act({ agent: "", site: "linear.app", result: "signed_out", how: "check", login: "" }), "storefront")).toBe(
      "lpm found linear.app signed out",
    );
  });
});

describe("activity by day", () => {
  it("puts each line under its own day, newest first", () => {
    const at = (day: number, hours: number) => new Date(2026, 11, day, hours, 11).getTime() / 1000;
    const now = new Date(2026, 11, 25, 9).getTime();
    const days = activityDays([at(25, 0), at(24, 22), at(24, 0), at(20, 8)].map((ts) => act({ ts })), now);
    expect(days.map((d) => d.acts.length)).toEqual([1, 2, 1]);
    expect(days.slice(0, 2).map((d) => d.label)).toEqual(["Today", "Yesterday"]);
    expect(days[2].label).toContain("20");
    expect(activityDays([], now)).toEqual([]);
  });
});

describe("replacedLogin", () => {
  const rows = [
    row({ loginId: "", belongs: "none", site: "localhost:3000", username: "" }),
    row({ loginId: "theirs", belongs: "shared", owner: "docs", mine: false, site: "github.com" }),
    row({ loginId: "own", site: "console.acme.dev", username: "dev@acme.dev" }),
    row({ loginId: "given", belongs: "shared", site: "linear.app", sharedWith: ["*"] }),
  ];
  const id = (site: string, username: string) => replacedLogin(rows, site, username)?.loginId;

  it("finds the login a save would replace, shared by this project or not", () => {
    expect(id(" https://Console.acme.dev/login ", " dev@acme.dev ")).toBe("own");
    expect(id("linear.app", "acme-bot")).toBe("given");
  });

  it("finds none for another account, another project's login or a site with no login", () => {
    expect(id("console.acme.dev", "Dev@acme.dev")).toBeUndefined();
    expect(id("console.acme.dev", "")).toBeUndefined();
    expect(id("github.com", "acme-bot")).toBeUndefined();
    expect(id("localhost:3000", "")).toBeUndefined();
  });
});

describe("site rows", () => {
  const same = (name: string) => name;

  it("name whose login it is", () => {
    expect(belongsLabel(row({}), "storefront", same)).toBe("storefront");
    expect(belongsLabel(row({ belongs: "shared", owner: "docs", sharedWith: ["*"] }), "storefront", same)).toBe("Shared · all projects");
    expect(belongsLabel(row({ belongs: "shared", owner: "docs", sharedWith: ["storefront"] }), "storefront", same)).toBe("Shared by docs");
    expect(belongsLabel(row({ belongs: "none", loginId: "" }), "storefront", same)).toBe("No login saved");
  });

  it("name projects as the sidebar does, matching them by id", () => {
    const labels: Record<string, string> = { "lpm-ZsAPOC": "lpm-issue", "docs-Qm3x": "Docs copy" };
    const nameOf = (name: string) => labels[name] ?? name;
    expect(belongsLabel(row({ owner: "lpm-ZsAPOC" }), "lpm-ZsAPOC", nameOf)).toBe("lpm-issue");
    expect(
      belongsLabel(row({ belongs: "shared", owner: "lpm-ZsAPOC", sharedWith: ["docs"] }), "lpm-ZsAPOC", nameOf),
    ).toBe("Shared · 1 more");
    expect(
      belongsLabel(row({ belongs: "shared", owner: "docs-Qm3x", sharedWith: ["lpm-ZsAPOC"] }), "lpm-ZsAPOC", nameOf),
    ).toBe("Shared by Docs copy");
  });

  it("know a paired Mac's own project names by the page's project", () => {
    expect(siteProjectKey("web", "peer-ab12cd34-web")).toBe("peer-ab12cd34-web");
    expect(siteProjectKey("peer-ab12cd34-api", "peer-ab12cd34-api")).toBe("peer-ab12cd34-api");
    expect(siteProjectKey("docs", "storefront")).toBe("docs");
    expect(siteProjectKey("", "peer-ab12cd34-web")).toBe("");
  });

  it("say whether agents are signed in and who used it last", () => {
    const now = Math.floor(Date.now() / 1000);
    expect(siteStatus(row({}))).toBe("Not checked yet");
    expect(siteStatus(row({ status: "in" }))).toBe("Signed in");
    expect(siteStatus(row({ status: "out", outSince: now - 2 * 3600 }))).toBe("Signed out 2h ago");
    expect(lastUsed(row({}))).toBe("Not yet");
    expect(lastUsed(row({ lastAgent: "Codex", lastUsed: now }))).toBe("Codex · just now");
  });
});

describe("siteAddress", () => {
  it("is the site's front page, over the scheme it was last seen with", () => {
    const at = (site: string, url: string) => siteAddress({ site, url });
    expect(at("console.acme.dev", "https://console.acme.dev/login?next=/")).toBe("https://console.acme.dev/");
    expect(at("192.168.1.20:8080", "http://192.168.1.20:8080/admin")).toBe("http://192.168.1.20:8080/");
  });

  it("is the site itself when lpm only saw another host's page, or none", () => {
    expect(siteAddress({ site: "acme.dev", url: "https://accounts.google.com/login" })).toBe("acme.dev");
    expect(siteAddress({ site: "localhost:3000", url: "" })).toBe("localhost:3000");
  });
});

describe("siteOfAddress", () => {
  it("names a typed address by its host, as lpm saves it", () => {
    expect(siteOfAddress(" https://Console.acme.dev/login?next=/x ")).toBe("console.acme.dev");
    expect(siteOfAddress("localhost:3000/login")).toBe("localhost:3000");
    expect(siteOfAddress("https://dev@github.com#top")).toBe("github.com");
    expect(siteOfAddress("github.com")).toBe("github.com");
  });
});
