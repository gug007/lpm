// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AccountUsage } from "../sidebarUsage";
import type { PoolAccount } from "../store/claudePool";
import { ClaudeAccountPoolRow } from "./ClaudeAccountPoolRow";

vi.mock("./AccountUsageColumn", () => ({ AccountUsageColumn: () => <span>usage</span> }));

const account = (over: Partial<PoolAccount> = {}) =>
  ({ id: "work", confirmed: true, signedIn: true, email: "ada@example.com", plan: "max", planLabel: "Max 5x", ...over }) as PoolAccount;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (props: Partial<Parameters<typeof ClaudeAccountPoolRow>[0]>) => {
  act(() =>
    root.render(
      <ClaudeAccountPoolRow
        label="Work"
        account={account()}
        needsAllowing={false}
        place={null}
        last={false}
        current={false}
        usage={{} as AccountUsage}
        onToggle={vi.fn()}
        onMove={vi.fn()}
        onAllow={vi.fn()}
        onSignIn={vi.fn()}
        {...props}
      />,
    ),
  );
  return host.firstElementChild!;
};

it("shows a signed-in account's usage ticked or not, in the same place", () => {
  const unticked = render({}).children;
  expect(host.textContent).toContain("usage");
  const place = [...unticked].findIndex((e) => e.textContent === "usage");
  expect(unticked[place + 1].className).toContain("w-5");
  const ticked = render({ place: 0 }).children;
  expect([...ticked].findIndex((e) => e.textContent === "usage")).toBe(place);
  expect(ticked[place + 1].querySelector("button")!.className).toContain("w-5");
});

it("keeps the button alone on an account that needs signing in or allowing", () => {
  render({ account: account({ signedIn: false, email: "" }) });
  expect(host.textContent).toContain("Sign in…");
  expect(host.textContent).not.toContain("usage");
  render({ needsAllowing: true });
  expect(host.textContent).toContain("Allow…");
  expect(host.textContent).not.toContain("usage");
});
