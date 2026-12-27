// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("../../bridge/commands", () => ({ TerminalClaimControl: vi.fn(() => Promise.resolve(null)) }));
vi.mock("./InteractivePane", () => ({ InteractivePane: () => null }));

import { InteractiveTab } from "./InteractiveTab";
import { applyControlOwner } from "../store/terminalControl";

const TID = "proj-1";
const PHONE = { kind: "mobile", id: "iphone", label: "iPhone" };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  applyControlOwner(TID, null);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(covered: boolean) {
  act(() => {
    root.render(
      <InteractiveTab
        terminalId={TID}
        visible
        covered={covered}
        fontSize={12}
        themeOverride={null}
        cwd=""
        sshRoot=""
          pages={{ outside: () => {} }}
        paneRef={() => {}}
      />,
    );
  });
}

describe("InteractiveTab", () => {
  it("offers to take control of a terminal shown elsewhere", () => {
    act(() => applyControlOwner(TID, PHONE));
    render(false);
    expect(container.textContent).toContain("Active in iPhone");
  });

  it("offers nothing while its chat covers it", () => {
    act(() => applyControlOwner(TID, PHONE));
    render(true);
    expect(container.textContent).not.toContain("Take control");
  });
});
