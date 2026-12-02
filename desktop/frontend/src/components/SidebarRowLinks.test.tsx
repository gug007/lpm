// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ open: vi.fn(), icon: vi.fn(), setAbout: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: (url: string) => mocks.open(url) }));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  LinkIcon: (url: string) => mocks.icon(url),
  SetProjectAbout: (name: string, about: string) => mocks.setAbout(name, about),
}));

import { linksIn } from "../aboutLinks";
import { isMac } from "../platform";
import { useAppStore } from "../store/app";
import { closeAboutEditor, openAboutEditor } from "../store/aboutEditor";
import type { ProjectInfo } from "../types";
import { AboutEditModal } from "./AboutEditModal";
import { AboutField } from "./AboutField";
import { SidebarRowLinks } from "./SidebarRowLinks";

const ABOUT =
  "Dark buttons.\nhttps://acme.atlassian.net/browse/AND-1423 https://acme.slack.com/archives/C1/p2 " +
  "https://github.com/acme/app/pull/9 https://sentry.io/issues/1";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.icon.mockResolvedValue(null);
  mocks.setAbout.mockResolvedValue(undefined);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  closeAboutEditor();
  vi.clearAllMocks();
});

const buttons = () => [...document.querySelectorAll("button")];

describe("SidebarRowLinks", () => {
  it("shows three icons, folds the rest into +N, and opens a link", () => {
    act(() =>
      root.render(<SidebarRowLinks project="app-2" label="App 2" about={ABOUT} links={linksIn(ABOUT)} named={false} />),
    );
    const opens = buttons().filter((b) => b.getAttribute("aria-label")?.startsWith("Open "));
    expect(opens.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Open AND-1423 in Jira",
      "Open the Slack thread",
      "Open pull request #9",
    ]);
    act(() => opens[1].click());
    expect(mocks.open).toHaveBeenCalledWith("https://acme.slack.com/archives/C1/p2");

    const more = buttons().find((b) => b.textContent === "+1")!;
    act(() => more.click());
    const card = document.querySelector('[role="dialog"]')!;
    expect(card.textContent).toContain("Dark buttons.");
    expect(card.textContent).toContain("Sentry");
  });

  it("names two links when asked to", () => {
    act(() =>
      root.render(<SidebarRowLinks project="app-2" label="App 2" about={ABOUT} links={linksIn(ABOUT)} named />),
    );
    expect(container.textContent).toContain("AND-1423");
    expect(container.textContent).toContain("Slack thread");
    expect(container.textContent).toContain("+2");
  });
});

describe("AboutField", () => {
  it("lists the links it holds under it", () => {
    act(() => root.render(<AboutField value={ABOUT} onChange={() => {}} ariaLabel="About" />));
    expect(container.textContent).toContain("4 links:");
    act(() => root.render(<AboutField value="Just words" onChange={() => {}} ariaLabel="About" />));
    expect(container.textContent).not.toContain("link");
  });
});

describe("AboutEditModal", () => {
  it("saves the About with the save keys", async () => {
    const project = { name: "app-2", label: "App 2", about: "Old" } as ProjectInfo;
    useAppStore.setState({ projects: [project] });
    act(() => root.render(<AboutEditModal />));
    act(() => openAboutEditor("app-2"));
    const field = document.querySelector("textarea")!;
    expect(field.value).toBe("Old");
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    act(() => {
      setter.call(field, "New https://x.io/a");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: isMac, ctrlKey: !isMac, bubbles: true }));
    });
    expect(mocks.setAbout).toHaveBeenCalledWith("app-2", "New https://x.io/a");
    expect(useAppStore.getState().projects[0].about).toBe("New https://x.io/a");
    expect(document.querySelector("textarea")).toBeNull();
  });
});
