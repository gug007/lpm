// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceTabInfo } from "../PaneView";
import { useServiceLogs } from "../../store/serviceLogs";
import { ServiceTabState } from "./ServiceTabState";
import { TabOverflowChip } from "./TabOverflowChip";
import { usePaneStripOverflow } from "./usePaneStripOverflow";

const hidden = vi.hoisted(() => ({ left: [] as string[], right: [] as string[] }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../hooks/useHiddenTabs", () => ({ STRIP_TAB_ATTR: "data-strip-tab", useHiddenTabs: () => hidden }));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = (node: ReactNode) => act(() => root.render(node));
const service = (over: Partial<ServiceTabInfo>): ServiceTabInfo => ({
  name: "web",
  output: "",
  sessionKey: "shop:web",
  cwd: "",
  ...over,
});

describe("a service's tab", () => {
  const tab = (over: Partial<ServiceTabInfo>, onOpenMenu = vi.fn()) => {
    show(
      <ServiceTabState
        service={service(over)}
        projectName="shop"
        paneId="p1"
        onShowErrors={() => {}}
        onOpenMenu={onOpenMenu}
      />,
    );
    return onOpenMenu;
  };

  it("shows one port and counts the rest, which its menu lists", () => {
    const open = tab({ ports: [3000, 9229, 9230, 24678] });
    expect(host.textContent).toBe(":3000+3");
    act(() => host.querySelector<HTMLElement>('[aria-label="Show all 4 ports of web"]')!.click());
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("counts nothing for a single port, or none", () => {
    tab({ ports: [3000] });
    expect(host.textContent).toBe(":3000");
    tab({ ports: [] });
    expect(host.textContent).toBe("");
  });
});

describe("the list of hidden tabs", () => {
  function Strip({ services }: { services: ServiceTabInfo[] }) {
    const overflow = usePaneStripOverflow({
      scrollRef: { current: null },
      edges: { left: false, right: true },
      services,
      tabs: [],
      filesViews: {},
      tabIcon: () => null,
      onSelectService: () => {},
      onSelectTab: () => {},
      scrollIntoView: () => {},
      deps: [],
    });
    return <TabOverflowChip side="right" entries={overflow.right} onSelect={() => {}} />;
  }
  const list = (services: ServiceTabInfo[]) => {
    hidden.right = services.map((s) => `svc:${s.name}`);
    show(<Strip services={services} />);
    const chip = host.querySelector<HTMLElement>("[aria-haspopup]")!;
    act(() => chip.click());
    const rows = [...host.querySelectorAll("button")].filter((b) => b !== chip).map((b) => b.textContent);
    return { chip, rows };
  };

  it("marks a crashed service on the count and on its row", () => {
    const { chip, rows } = list([
      service({ name: "web", ports: [3000] }),
      service({ name: "api", ports: [4000], exited: true, exitCode: 1 }),
    ]);
    expect(chip.getAttribute("aria-label")).toBe("2 more tabs to the right, api crashed");
    expect(chip.querySelector("svg title")?.textContent).toBe("api crashed");
    expect(rows).toEqual(["web:3000", "apiCrashed: exited with code 1exit 1"]);
  });

  it("doesn't call one lpm is starting again, or one that was stopped, crashed", () => {
    const { chip, rows } = list([
      service({ name: "web", exited: true, exitCode: 1, restarting: { at: 0, wait: 5, try: 1, of: 5 } }),
      service({ name: "job", exited: true, exitCode: 0 }),
    ]);
    expect(chip.getAttribute("aria-label")).toBe("2 more tabs to the right");
    expect(rows).toEqual(["webstarting again", "jobexited"]);
  });

  it("shows errors and an unfinished ready check in place of the port", () => {
    useServiceLogs.setState({ counts: { "shop:web": { errors: 7 } } } as never);
    const { rows } = list([
      service({ name: "web", ports: [3000] }),
      service({ name: "api", sessionKey: "shop:api", ports: [4000], readiness: "notReady" }),
    ]);
    expect(rows).toEqual(["web7", "apiNot ready"]);
    useServiceLogs.setState({ counts: {} });
  });
});
