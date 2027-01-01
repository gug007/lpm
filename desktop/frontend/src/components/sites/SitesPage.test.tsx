// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteRow, SitesPageData } from "../../sites";
import { useAppStore } from "../../store/app";
import type { ProjectInfo } from "../../types";

const mocks = vi.hoisted(() => ({
  page: null as unknown as SitesPageData,
  signIn: vi.fn((..._args: unknown[]) =>
    Promise.resolve({ how: "opened", note: "" }),
  ),
  signedIn: vi.fn((..._args: unknown[]) => Promise.resolve()),
  add: vi.fn((..._args: unknown[]) => Promise.resolve()),
  remove: vi.fn((..._args: unknown[]) => Promise.resolve()),
  forget: vi.fn((..._args: unknown[]) => Promise.resolve()),
  askAgain: vi.fn((..._args: unknown[]) => Promise.resolve()),
  act: vi.fn((..._args: unknown[]) => Promise.resolve({ ok: true })),
  pickFile: vi.fn((..._args: unknown[]) =>
    Promise.resolve({
      token: "t1",
      name: "Chrome Passwords.csv",
      rows: [
        {
          site: "localhost:3000",
          username: "admin",
          saved: false,
          used: true,
          sensitive: false,
        },
        {
          site: "console.acme.dev",
          username: "dev@acme.dev",
          saved: true,
          used: false,
          sensitive: false,
        },
        {
          site: "mail.google.com",
          username: "dev@acme.dev",
          saved: false,
          used: false,
          sensitive: true,
        },
      ],
    }),
  ),
  importSave: vi.fn((..._args: unknown[]) => Promise.resolve(2)),
}));

vi.mock("../../../bridge/commands", () => ({
  SitesPage: vi.fn(() => Promise.resolve(mocks.page)),
  SitesCheck: vi.fn(() => Promise.resolve()),
  SiteSignIn: mocks.signIn,
  SiteSignedIn: mocks.signedIn,
  SiteSignOut: vi.fn(() => Promise.resolve()),
  SiteRemove: mocks.forget,
  SiteAskAgain: mocks.askAgain,
  LoginCheck: vi.fn(() => Promise.resolve({})),
  LoginAdd: mocks.add,
  LoginEdit: vi.fn(() => Promise.resolve()),
  LoginRemove: mocks.remove,
  AgentBrowserAct: mocks.act,
  SignInsStopEverything: vi.fn(() => Promise.resolve(0)),
  ChromePasswordSettings: vi.fn(() => Promise.resolve()),
  ChromeImportPick: mocks.pickFile,
  ChromeImportSave: mocks.importSave,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import { SitesPage } from "./SitesPage";

const row = (over: Partial<SiteRow>): SiteRow => ({
  site: "console.acme.dev",
  username: "dev@acme.dev",
  loginId: "l1",
  belongs: "own",
  owner: "storefront",
  sharedWith: [],
  mine: true,
  rule: "always",
  code: "none",
  url: "https://console.acme.dev/",
  status: "in",
  checked: 1,
  outSince: 0,
  lastAgent: "Codex",
  lastUsed: Math.floor(Date.now() / 1000),
  never: false,
  item: "",
  ...over,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  for (const fn of [
    mocks.signIn,
    mocks.signedIn,
    mocks.add,
    mocks.remove,
    mocks.forget,
    mocks.askAgain,
    mocks.act,
    mocks.pickFile,
    mocks.importSave,
  ])
    fn.mockClear();
  mocks.page = {
    sites: [
      row({}),
      row({
        site: "github.com",
        username: "acme-bot",
        loginId: "l2",
        belongs: "shared",
        owner: "docs",
        sharedWith: ["*"],
        mine: false,
        rule: "touchId",
      }),
      row({
        site: "localhost:3000",
        username: "",
        loginId: "",
        belongs: "none",
        owner: "",
        rule: null,
        code: null,
        status: "out",
        outSince: 1,
      }),
    ],
    activity: [],
    browser: {
      ok: true,
      project: "storefront",
      mode: "lpm",
      running: true,
      connected: 2,
    },
    family: ["storefront-2"],
    projects: ["docs", "api"],
    touchId: true,
    onePassword: true,
    machine: "",
  };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useAppStore.setState({ projects: [] });
});

function button(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find((b) =>
    b.textContent?.trim().startsWith(label),
  );
}

function rowOf(site: string): HTMLElement {
  return [...document.querySelectorAll<HTMLElement>('[role="row"]')].find((r) =>
    r.textContent?.includes(site),
  )!;
}

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function show() {
  await act(async () => {
    root.render(
      <SitesPage
        projectName="storefront"
        back={{ label: "storefront", onClick: () => {} }}
      />,
    );
  });
}

describe("SitesPage", () => {
  it("lists each site with whose login it is, its status and when lpm may use it", async () => {
    await show();
    const text = document.body.textContent ?? "";
    expect(text).toContain(
      "Profile: storefront · shared with 1 duplicate or worktree",
    );
    expect(text).toContain("Running");
    expect(text).toContain("2 agents connected · closes after 10 idle minutes");
    expect(rowOf("console.acme.dev").textContent).toContain(
      "Always · no prompts",
    );
    expect(rowOf("github.com").textContent).toContain("Shared · all projects");
    expect(rowOf("github.com").textContent).toContain("Ask with Touch ID");
    expect(rowOf("localhost:3000").textContent).toContain("No login saved");
  });

  it("opens a site with no login for the person, then notes it signed in when they say Done", async () => {
    await show();
    await act(async () =>
      [...rowOf("localhost:3000").querySelectorAll("button")]
        .find((b) => b.textContent === "Sign in")!
        .click(),
    );
    expect(mocks.signIn).toHaveBeenCalledWith("storefront", "localhost:3000");
    await act(async () => button("Done")?.click());
    expect(mocks.signedIn).toHaveBeenCalledWith(
      "storefront",
      "localhost:3000",
      true,
    );
  });

  it("lets agents ask again for a site they were told never to", async () => {
    mocks.page.sites.push(
      row({
        site: "ads.google.com",
        username: "",
        loginId: "",
        belongs: "none",
        owner: "",
        rule: null,
        code: null,
        status: "",
        never: true,
      }),
    );
    await show();
    const never = rowOf("ads.google.com");
    expect(never.textContent).toContain("Never");
    expect(never.textContent).toContain("Agents can’t ask");
    await act(async () =>
      [...never.querySelectorAll<HTMLButtonElement>("button")].at(-1)!.click(),
    );
    expect(button("Remove from this list")).toBeUndefined();
    await act(async () => button("Let agents ask again")?.click());
    expect(mocks.askAgain).toHaveBeenCalledWith("storefront", "ads.google.com");
  });

  it("adds a login by hand, kept from agents", async () => {
    await show();
    await act(async () => button("Add login")?.click());
    const [site, user, password] = [
      ...document.querySelectorAll<HTMLInputElement>(
        "form input:not([type=radio])",
      ),
    ];
    expect(button("Save login")?.disabled).toBe(true);
    await type(site, "auth.acme.dev");
    await type(user, "ops@acme.dev");
    await type(password, "hunter2");
    await act(async () => button("Save login")?.click());
    expect(mocks.add).toHaveBeenCalledWith("storefront", {
      site: "auth.acme.dev",
      username: "ops@acme.dev",
      password: "hunter2",
      share: "only",
      projects: [],
      code: "none",
      key: "",
      rule: "ask",
    });
  });

  it("lets only the project that saved a login change it", async () => {
    await show();
    await act(async () =>
      rowOf("github.com")
        .querySelector<HTMLButtonElement>('[aria-label="More for github.com"]')!
        .click(),
    );
    expect(button("Change login")).toBeUndefined();
    expect(button("Remove login")).toBeUndefined();
    expect(document.body.textContent).toContain(
      "Shared by docs with all projects",
    );
  });

  it("takes a site off the list only when no login is saved for it", async () => {
    await show();
    const openMenu = (site: string) =>
      act(async () =>
        rowOf(site)
          .querySelector<HTMLButtonElement>(`[aria-label="More for ${site}"]`)!
          .click(),
      );
    await openMenu("console.acme.dev");
    expect(button("Remove login")).toBeDefined();
    expect(button("Remove from this list")).toBeUndefined();
    await act(async () => button("Change login")?.click());
    await act(async () => button("Cancel")?.click());
    await openMenu("localhost:3000");
    await act(async () => button("Remove from this list")?.click());
    expect(mocks.forget).toHaveBeenCalledWith("storefront", "localhost:3000");
  });

  it("imports the logins ticked in the file Chrome exported, then deletes it", async () => {
    await show();
    await act(async () => button("Import from Chrome")?.click());
    await act(async () => button("Choose the file")?.click());
    expect(mocks.pickFile).toHaveBeenCalledWith("storefront");
    const text = document.body.textContent ?? "";
    expect(text).toContain(
      "3 website logins in “Chrome Passwords.csv”. lpm ticked the 2 that storefront keeps or its agents use.",
    );
    expect(text).toContain("Suggested · 2");
    expect(text).toContain("Agents here used it");
    expect(text).toContain("Saved · gets the new password");
    const listed = () =>
      [...document.querySelectorAll("label")].some((l) =>
        l.textContent?.includes("mail.google.com"),
      );
    expect(listed()).toBe(false);
    await act(async () => button("Untick all")?.click());
    const importButton = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Import",
    );
    expect(importButton?.disabled).toBe(true);
    await act(async () => button("Tick all")?.click());
    expect(button("Import 2 logins")?.disabled).toBe(false);
    await act(async () => button("1 more in the file · mail.google.com")?.click());
    expect(listed()).toBe(true);
    const tick = (site: string) =>
      [...document.querySelectorAll("label")]
        .find((l) => l.textContent?.includes(site))!
        .querySelector("input")!;
    await act(async () => tick("console.acme.dev").click());
    await act(async () => tick("mail.google.com").click());
    expect(document.body.textContent).toContain(
      "Email, banking and accounts like them get “Ask with Touch ID”.",
    );
    await act(async () => button("Import 2 logins")?.click());
    expect(mocks.importSave).toHaveBeenCalledWith(
      "storefront",
      "t1",
      [
        { site: "localhost:3000", username: "admin" },
        { site: "mail.google.com", username: "dev@acme.dev" },
      ],
      "ask",
      true,
    );
  });

  it("switches the project's agents to My Chrome", async () => {
    await show();
    const myChrome = [...document.querySelectorAll("label")].find((l) =>
      l.textContent?.startsWith("My Chrome"),
    )!;
    await act(async () => myChrome.querySelector("input")!.click());
    expect(mocks.act).toHaveBeenCalledWith("storefront", "use", "my-chrome");
  });

  it("names a labelled duplicate and the projects it shares with as the sidebar does", async () => {
    useAppStore.setState({
      projects: [
        { name: "lpm", label: "LPM" },
        { name: "lpm-ZsAPOC", label: "lpm-issue", parentName: "lpm" },
        { name: "docs", label: "Docs" },
        { name: "lpm-Qm3x", parentName: "lpm" },
      ] as ProjectInfo[],
    });
    mocks.page = {
      ...mocks.page,
      sites: [
        row({ owner: "lpm-ZsAPOC" }),
        row({
          site: "github.com",
          loginId: "l2",
          belongs: "shared",
          owner: "docs",
          sharedWith: ["lpm-ZsAPOC"],
          mine: false,
        }),
      ],
      browser: { ...mocks.page.browser, project: "lpm-ZsAPOC" },
      projects: ["docs", "lpm-Qm3x"],
    };
    await show();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Profile: lpm-issue");
    expect(text).toContain("Sites lpm-issue's agents can sign in to");
    expect(rowOf("console.acme.dev").textContent).toContain("lpm-issue");
    expect(rowOf("github.com").textContent).toContain("Shared by Docs");
    expect(text).not.toContain("ZsAPOC");
    await act(async () => button("Add login")?.click());
    await act(async () => button("lpm-issue + picked")?.click());
    expect(button("Docs")).toBeDefined();
    expect(button("LPM-Qm3x")).toBeDefined();
    expect(button("docs")).toBeUndefined();
  });

  it("keeps a paired server's logins here, with nobody to sign in on the server by hand", async () => {
    mocks.page = {
      ...mocks.page,
      sites: [row({ belongs: "own", owner: "peer-ab12cd34-api" })],
      browser: { ...mocks.page.browser, project: "peer-ab12cd34-api", noScreen: true },
      family: [],
      projects: [],
      machine: "build-box",
    };
    await show();
    const text = document.body.textContent ?? "";
    expect(text).toContain("build-box has no screen, so this Mac keeps its logins");
    expect(text).toContain("Sites api's agents can sign in to");
    expect(text).not.toContain("peer-ab12cd34");
    expect(button("Check sites now")).toBeUndefined();
    expect(button("Sign in")).toBeUndefined();
    const labels = [...document.querySelectorAll("label")].map((l) => l.textContent ?? "");
    expect(labels.some((l) => l.startsWith("My Chrome"))).toBe(false);
    await act(async () => button("Add login")?.click());
    const dialog = document.body.textContent ?? "";
    expect(dialog).not.toContain("Which projects");
    expect(dialog).not.toContain("I always sign in myself");
  });
});
