import { describe, expect, it } from "vitest";
import { hasWords, iconSite, linkGlyph, linksIn, parseLink } from "./aboutLinks";

describe("parseLink", () => {
  it("names a ticket by its key", () => {
    expect(parseLink("https://acme.atlassian.net/browse/and-1423").name).toBe("AND-1423");
    expect(parseLink("https://jira.acme.dev/browse/OPS-7?focused=1").kind).toBe("jira");
    expect(parseLink("https://linear.app/acme/issue/ENG-42/fix-login").what).toBe("ENG-42 in Linear");
  });

  it("names threads, pull requests and issues", () => {
    expect(parseLink("https://acme.slack.com/archives/C05DSGN/p1733140012").name).toBe("Slack thread");
    expect(parseLink("https://github.com/acme/app/pull/812/files").name).toBe("#812");
    expect(parseLink("https://github.com/acme/app/issues/31").kind).toBe("issue");
    expect(parseLink("https://gitlab.com/acme/app/-/merge_requests/9").name).toBe("!9");
  });

  it("falls back to the site", () => {
    const l = parseLink("https://www.Example.com/docs/a).");
    expect(l.url).toBe("https://www.Example.com/docs/a");
    expect(l).toMatchObject({ kind: "web", name: "example.com", host: "example.com" });
    expect(parseLink("https://notslack.com/archives/x").kind).toBe("web");
  });
});

describe("linksIn", () => {
  it("lists each link once, in order", () => {
    const text =
      "Buttons lose contrast.\nTicket: https://acme.atlassian.net/browse/AND-1423, " +
      "thread (https://acme.slack.com/archives/C1/p2). Again https://acme.atlassian.net/browse/AND-1423";
    expect(linksIn(text).map((l) => l.name)).toEqual(["AND-1423", "Slack thread"]);
    expect(linksIn("")).toEqual([]);
    expect(linksIn("half typed https://")).toEqual([]);
  });
});

describe("named links", () => {
  it("names a link by the words it's written with", () => {
    const text = "Explore [GitHub](https://github.com) and [the ticket](https://acme.atlassian.net/browse/AND-1).";
    expect(linksIn(text).map((l) => [l.name, l.url])).toEqual([
      ["GitHub", "https://github.com"],
      ["the ticket", "https://acme.atlassian.net/browse/AND-1"],
    ]);
    expect(linksIn("Bare https://github.com/acme/app/pull/3")[0].name).toBe("#3");
  });

  it("tells words from links alone", () => {
    expect(hasWords("https://x.io/a https://y.io")).toBe(false);
    expect(hasWords("[Docs](https://x.io)")).toBe(true);
  });
});

describe("icons", () => {
  it("draws a letter per kind or site", () => {
    expect(linkGlyph(parseLink("https://acme.slack.com/archives/C1/p2"))).toBe("#");
    expect(linkGlyph(parseLink("https://docs.rs/serde"))).toBe("D");
  });

  it("keys icons by host and port", () => {
    expect(iconSite("https://Acme.Atlassian.net/browse/A-1")).toBe("acme.atlassian.net");
    expect(iconSite("http://localhost:3000/x")).toBe("localhost:3000");
    expect(iconSite("mailto:a@b.c")).toBeNull();
  });
});
