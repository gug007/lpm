// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MailAccount } from "../../settings/mailCommands";
import { MailMatches } from "./MailMatches";
import { useMailMatches } from "./useMailMatches";

const here = vi.fn();
const there = vi.fn();
vi.mock("../../settings/machineCommands", () => ({
  machineCommands: (slug: string | null) => ({ mail: { preview: slug ? there : here } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WORK: MailAccount = { id: "1", name: "Work", address: "me@work.example", state: "listening" };
const ONE = { count: 1, emails: [{ from: "Stripe", subject: "Past due", at: Date.now() }], unchecked: [] };

interface Asked {
  search: string;
  account?: string;
  slug?: string | null;
  accounts?: MailAccount[] | null;
}

function Harness({ search, account = "", slug = null, accounts = [WORK] }: Asked) {
  const matches = useMailMatches(slug, search, account, accounts);
  return matches && <MailMatches matches={matches} />;
}

let host: HTMLDivElement;
let root: Root;
const render = (asked: Asked) => act(async () => root.render(<Harness {...asked} />));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const text = () => host.textContent ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  here.mockReset().mockResolvedValue(ONE);
  there.mockReset().mockResolvedValue(ONE);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("the emails an automation would start on", () => {
  it("asks once typing stops, for what was typed last", async () => {
    await render({ search: "" });
    await wait(0);
    here.mockClear();
    for (const search of ["f", "fr", "from:stripe"]) {
      await render({ search });
      await wait(200);
    }
    expect(here).not.toHaveBeenCalled();
    expect(text()).toContain("Checking the last 30 days…");
    await wait(600);
    expect(here.mock.calls).toEqual([["from:stripe", ""]]);
    expect(text()).toContain("1 email in the last 30 days matches");
    expect(text()).toContain("StripePast dueToday");
  });

  it("warns when nothing matches", async () => {
    here.mockResolvedValue({ count: 0, emails: [], unchecked: [] });
    await render({ search: "from:strpe", account: "work" });
    await wait(600);
    expect(text()).toBe("No email from the last 30 days matches");
    expect(host.querySelector("p")?.className).toContain("amber");
  });

  it("drops an answer to a search that has changed since", async () => {
    let first = (_: unknown) => {};
    here.mockImplementationOnce(() => new Promise((done) => (first = done)));
    await render({ search: "old" });
    await wait(600);
    await render({ search: "new" });
    await wait(600);
    await act(async () => first({ count: 9, emails: [], unchecked: [] }));
    expect(text()).toContain("1 email in the last 30 days matches");
  });

  it("asks nothing without the account, and shows nothing on an older lpm", async () => {
    await render({ search: "x", accounts: [] });
    await wait(600);
    await render({ search: "x", account: "Support" });
    await wait(600);
    expect(here).not.toHaveBeenCalled();
    expect(text()).toBe("");
    there.mockRejectedValue("command mail_search_preview not found");
    await render({ search: "x", slug: "studio" });
    await wait(600);
    expect(text()).toBe("");
  });

  it("says why it couldn't look", async () => {
    here.mockRejectedValue("Can't reach Gmail: timed out");
    await render({ search: "x" });
    await wait(600);
    expect(text()).toBe("Couldn't check your recent mail: Can't reach Gmail: timed out");
  });
});
