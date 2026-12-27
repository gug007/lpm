// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const peers = vi.hoisted(() => ({
  connected: false,
  changed: () => {},
}));
vi.mock("../../../bridge/commands", () => ({
  PeerState: async () => ({
    peers: [{ slug: "0a1b2c3d", alias: "mac-studio", host: "studio.local", connected: peers.connected }],
  }),
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: () => void) => {
    if (name === "peer-state-changed") peers.changed = cb;
    return () => {};
  },
}));

import { DiffPoolRow } from "./DiffPoolRow";
import { useDiffWhitespace } from "./diffWhitespace";
import { createDiffRowsStore, type DiffRowsStore } from "./diffPoolRows";

let container: HTMLDivElement;
let root: Root;
let store: DiffRowsStore;
const onRetry = vi.fn();

const show = (path = "src/lib/billing.ts", projectRoot = "/p") =>
  act(async () =>
    root.render(
      <DiffPoolRow
        path={path}
        status="modified"
        mode="working"
        images={{ root: projectRoot, mode: "working", base: "" }}
        excluded={false}
        viewed={false}
        changedSinceViewed={false}
        store={store}
        frameRef={() => {}}
        bodyRef={() => {}}
        onSave={() => {}}
        onResolve={() => {}}
        onRetry={onRetry}
      />,
    ),
  );

const tryAgain = () =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === "Try again");

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  peers.connected = false;
  onRetry.mockClear();
  store = createDiffRowsStore();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("DiffPoolRow", () => {
  it("names the file apart from its folder, with the whole path on hover", async () => {
    await show();
    const path = container.querySelector('[title="src/lib/billing.ts"]')!;
    expect([...path.children].map((el) => el.textContent)).toEqual(["src/lib", "/billing.ts"]);
    await show("README.md");
    expect(container.querySelector('[title="README.md"]')!.textContent).toBe("README.md");
  });

  it("says a diff didn't load and why, and reads it again when asked", async () => {
    store.getState().patch("src/lib/billing.ts", { failure: "git stopped" });
    await show();
    expect(container.textContent).toContain("Couldn't load this diff");
    expect(container.textContent).toContain("git stopped");
    act(() => tryAgain()!.click());
    expect(onRetry).toHaveBeenCalledWith("src/lib/billing.ts");
    act(() => store.getState().patch("src/lib/billing.ts", { retrying: true }));
    expect(tryAgain()).toBeUndefined();
    act(() => store.getState().patch("src/lib/billing.ts", { failure: undefined, retrying: false }));
    expect(container.textContent).not.toContain("Couldn't load");
  });

  it("says when only whitespace changed, while that is hidden", async () => {
    store.getState().patch("src/lib/billing.ts", { onlyWhitespace: true });
    await show();
    expect(container.textContent).not.toContain("Only whitespace changed");
    act(() => useDiffWhitespace.getState().setHidden(true));
    expect(container.textContent).toContain("Only whitespace changed");
    act(() => useDiffWhitespace.getState().setHidden(false));
  });

  it("names the computer it can't reach, and reads again once that is back", async () => {
    store.getState().patch("src/lib/billing.ts", { failure: "peer not connected" });
    await show("src/lib/billing.ts", "/@peer-0a1b2c3d/Users/me/app");
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(container.textContent).toContain("Can't reach mac-studio");
    expect(onRetry).not.toHaveBeenCalled();
    peers.connected = true;
    await act(async () => peers.changed());
    expect(onRetry).toHaveBeenCalledWith("src/lib/billing.ts");
  });
});
