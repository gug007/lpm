// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { here, there } = vi.hoisted(() => ({ here: vi.fn(), there: vi.fn() }));
vi.mock("../../../../bridge/commands", () => ({ CheckAICLIs: here, PeerInvoke: there }));

import { THIS_COMPUTER, type JobComputer } from "./useJobComputer";
import { useMissingAgents } from "./useMissingAgents";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STUDIO: JobComputer = { slug: "studio", name: "Studio", reachable: true };

let root: Root;
let missing: string[];
function Probe({ computer }: { computer: JobComputer }) {
  missing = useMissingAgents(true, computer);
  return null;
}
const render = (computer: JobComputer) => act(async () => root.render(<Probe computer={computer} />));

beforeEach(() => {
  here.mockResolvedValue({ claude: true, codex: false, gemini: true, opencode: true });
  there.mockReset().mockResolvedValue({ claude: true, codex: true, gemini: false });
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("asks the computer the automation runs on", async () => {
  await render(THIS_COMPUTER);
  expect(missing).toEqual(["codex"]);
  await render(STUDIO);
  expect(there).toHaveBeenCalledWith("studio", "check_aicl_is", {});
  // An lpm there that doesn't know OpenCode hasn't said it's missing.
  expect(missing).toEqual(["gemini"]);
});

it("says nothing of a computer it can't ask", async () => {
  await render({ ...STUDIO, reachable: false });
  expect(there).not.toHaveBeenCalled();
  expect(missing).toEqual([]);
  there.mockRejectedValue(new Error("gone"));
  await render(STUDIO);
  expect(missing).toEqual([]);
});
