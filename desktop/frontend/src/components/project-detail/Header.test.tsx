// @vitest-environment happy-dom
import { act, createRef, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerClient } from "../../peer/usePeerState";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({
  PeerReconnect: vi.fn(() => Promise.resolve()),
  PeerWake: vi.fn(() => Promise.resolve()),
}));

import * as commands from "../../../bridge/commands";
import { Header } from "./Header";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(actionsWrapped: boolean, machineName?: string) {
  const onRowContextMenu = vi.fn();
  act(() =>
    root.render(
      <Header
        projectName="web"
        machineName={machineName}
        showProjectName
        sidebarCollapsed={false}
        rowRef={createRef<HTMLDivElement>()}
        innerRef={createRef<HTMLDivElement>()}
        actionsWrapped={actionsWrapped}
        actions={<span data-testid="actions">actions</span>}
        controls={null}
        onRowContextMenu={onRowContextMenu}
      />,
    ),
  );
  return onRowContextMenu;
}

const rightClick = (el: Element) =>
  act(() => {
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  });

describe("Header", () => {
  it("hands right-clicks on its row to the row menu", () => {
    const handler = render(false);
    rightClick(container.querySelector("h1")!);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("does so on the wrapped actions row too", () => {
    const handler = render(true);
    rightClick(container.querySelector('[data-testid="actions"]')!);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("names the connected computer a project runs on", () => {
    render(false, "Studio Mac");
    expect(container.querySelector("h1")!.textContent).toBe("webStudio Mac");
  });

  it("shows only the project name for a local project", () => {
    render(false);
    expect(container.querySelector("h1")!.textContent).toBe("web");
  });
});

describe("Header tags", () => {
  const peer = (over: Partial<PeerClient> = {}): PeerClient => ({
    slug: "aaaaaaaa",
    alias: "Studio Mac",
    host: "10.0.0.2",
    port: 8766,
    enabled: true,
    connected: true,
    ...over,
  });
  const silent = { health: "silent", rttMs: null, waitingSecs: 9 } as const;

  function renderTags(props: Partial<ComponentProps<typeof Header>>) {
    act(() =>
      root.render(
        <Header
          projectName="web"
          showProjectName
          sidebarCollapsed={false}
          rowRef={createRef<HTMLDivElement>()}
          innerRef={createRef<HTMLDivElement>()}
          actionsWrapped={false}
          actions={null}
          controls={null}
          {...props}
        />,
      ),
    );
  }
  const button = () => container.querySelector("button");

  it("turns the computer's tag into its state, with the way back", () => {
    renderTags({ machineName: "Studio Mac", machinePeer: peer({ link: silent }) });
    expect(container.querySelector("[title*='minute of silence']")?.textContent).toBe("Studio Mac · Not responding");
    expect(container.querySelector("[role=status]")?.textContent).toContain("Studio Mac isn't responding.");
    expect(button()?.getAttribute("aria-label")).toBe("Reconnect Studio Mac");
    act(() => button()!.click());
    expect(commands.PeerReconnect).toHaveBeenCalledWith("aaaaaaaa");
  });

  it("offers to wake one lpm can wake, and nothing for a slow one", () => {
    renderTags({ machineName: "Studio Mac", machinePeer: peer({ link: silent, canWake: true }) });
    act(() => button()!.click());
    expect(commands.PeerWake).toHaveBeenCalledWith("aaaaaaaa");
    const slow = { health: "slow", rttMs: 1500, waitingSecs: 0 } as const;
    renderTags({ machineName: "Studio Mac", machinePeer: peer({ link: slow }) });
    expect(container.querySelector("h1")!.textContent).toContain("Studio Mac · Slow");
    expect(button()).toBeNull();
  });

  it("names the computer to a screen reader and on hover, whatever the tag has room for", () => {
    renderTags({ projectName: "saas-app", machineName: "Studio Mac", machinePeer: peer({ link: silent }) });
    const title = container.querySelector("h1")!;
    expect(title.hasAttribute("data-trouble")).toBe(true);
    expect(container.querySelector("[title*='minute of silence']")!.getAttribute("title")).toContain("Studio Mac");
    expect(button()!.title).toBe("Reconnect Studio Mac");
    expect(button()!.querySelector("svg")).toBeTruthy();
    renderTags({ projectName: "saas-app", machineName: "Studio Mac", machinePeer: peer() });
    expect(title.hasAttribute("data-trouble")).toBe(false);
    expect(container.querySelector("[title='Runs on Studio Mac']")).toBeTruthy();
  });

  it("never shortens a short project name before everything else has given way", () => {
    renderTags({ projectName: "saas-app" });
    expect(container.querySelector("[data-project-name]")!.className).not.toContain("short-name");
    renderTags({ projectName: "customer-billing-portal-server" });
    expect(container.querySelector("[data-project-name]")!.className).toContain("short-name");
  });

  it("still says it where the header hides the project's name", () => {
    renderTags({ showProjectName: false, machineName: "Studio Mac", machinePeer: peer() });
    expect(container.textContent).toBe("");
    renderTags({ showProjectName: false, machineName: "Studio Mac", machinePeer: peer({ link: silent }) });
    expect(container.textContent).toContain("Studio Mac · Not responding");
    expect(container.querySelector("h1")).toBeNull();
  });

  it("names an SSH project's server, never who signs in", () => {
    renderTags({ sshHost: "staging" });
    expect(container.querySelector("h1")!.textContent).toBe("webSSH · staging");
    renderTags({ sshHost: "root@10.0.0.9" });
    expect(container.querySelector("h1")!.textContent).toBe("webSSH · 10.0.0.9");
    expect(container.innerHTML).not.toContain("root");
    renderTags({ sshHost: "" });
    expect(container.querySelector("h1")!.textContent).toBe("webSSH");
  });
});
