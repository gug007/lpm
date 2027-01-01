// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteRow } from "../../sites";

const h = vi.hoisted(() => ({ acted: vi.fn((..._args: unknown[]) => Promise.resolve({ ok: true })), failed: vi.fn() }));
vi.mock("../../../bridge/commands", () =>
  Object.fromEntries(
    [
      "LoginAdd",
      "LoginEdit",
      "LoginRemove",
      "LoginCheck",
      "SiteAskAgain",
      "SiteRemove",
      "SiteSignedIn",
      "SiteSignIn",
      "SiteSignOut",
      "ChromePasswordSettings",
      "ChromeImportPick",
      "ChromeImportSave",
    ]
      .map((name) => [name, () => Promise.resolve({})] as [string, unknown])
      .concat([["AgentBrowserAct", h.acted]]),
  ),
);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn(), error: h.failed, info: vi.fn() } }));

import { SitesList } from "./SitesList";

const row: SiteRow = {
  site: "console.acme.dev",
  username: "dev@acme.dev",
  loginId: "l1",
  belongs: "own",
  owner: "storefront",
  sharedWith: [],
  mine: true,
  rule: "always",
  code: "none",
  url: "https://console.acme.dev/login?next=/",
  status: "in",
  checked: 1,
  outSince: 0,
  lastAgent: "Codex",
  lastUsed: 1,
  never: false,
  item: "",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  h.acted.mockClear();
  h.failed.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const draw = (more: { myChrome?: boolean; noScreen?: boolean } = {}) =>
  act(async () =>
    root.render(
      <SitesList
        project="storefront"
        nameOf={(name) => name}
        rows={[row]}
        projects={[]}
        touchId={false}
        onePassword={false}
        myChrome={false}
        {...more}
      />,
    ),
  );
const press = (button: Element | null | undefined) => act(async () => (button as HTMLButtonElement).click());
const openMenu = () => press(document.querySelector('[aria-label="More for console.acme.dev"]'));
const items = () => [...document.querySelectorAll("[data-context-menu] button")];

describe("opening a site from its row", () => {
  it("is first in the menu, and opens the site's front page", async () => {
    await draw();
    await openMenu();
    expect(items().map((b) => b.textContent)).toEqual(["Open in the agent browser", "Change login…", "Remove login"]);
    await press(items()[0]);
    expect(h.acted.mock.calls).toEqual([["storefront", "open", undefined, "https://console.acme.dev/"]]);
    expect(items()).toEqual([]);
  });

  it("works from the site's name too", async () => {
    await draw();
    await press(document.querySelector('[aria-label^="console.acme.dev,"]'));
    expect(h.acted).toHaveBeenCalledTimes(1);
  });

  it("says where it opens with My Chrome, and why it couldn't", async () => {
    h.acted.mockRejectedValueOnce("The lpm extension isn't connected");
    await draw({ myChrome: true });
    await openMenu();
    await press(items().find((b) => b.textContent === "Open in Chrome"));
    expect(h.failed).toHaveBeenCalledWith("Couldn't open console.acme.dev", {
      description: "The lpm extension isn't connected",
    });
  });

  it("isn't offered where there's no screen", async () => {
    await draw({ noScreen: true });
    await openMenu();
    expect(items()[0].textContent).toBe("Change login…");
    expect(document.querySelector('[aria-label^="console.acme.dev,"]')).toBeNull();
  });
});
