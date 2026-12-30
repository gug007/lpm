// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../../bridge/commands", () => ({ PeerInvoke: () => Promise.reject(new Error("offline")) }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { prefixName } from "../../peer/markers";
import { useAccountsStore } from "../../store/accounts";
import { useMachineClaudeStore } from "../../store/machineClaude";
import { parseYaml } from "../../visualConfigYaml";
import { ClaudeAccountField } from "./ClaudeAccountField";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useAccountsStore.setState({ accounts: [{ id: "here", label: "This Mac's" }], statuses: {} });
  useMachineClaudeStore.setState({
    machines: { abcdef12: { accounts: [{ id: "there", label: "Studio's" }], statuses: {}, usage: {}, pool: null } },
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function options(projectName: string, yaml = "name: web\n"): Promise<string[]> {
  await act(async () =>
    root.render(<ClaudeAccountField projectName={projectName} form={parseYaml(yaml)} onChange={vi.fn()} />),
  );
  return [...host.querySelectorAll("option")].map((o) => o.textContent ?? "");
}

it("offers the accounts of the computer the project is on", async () => {
  const settings = "Same as Settings — Main login";
  expect(await options("web")).toEqual([settings, "Main login", "This Mac's"]);
  expect(await options(prefixName("abcdef12", "web"))).toEqual([settings, "Main login", "Studio's"]);
});

it("calls an account removed only once the computer's accounts are known", async () => {
  expect(await options("web", "claudeAccount: gone\n")).toContain("Removed account");
  expect(await options(prefixName("bbbbbb22", "web"), "claudeAccount: gone\n")).toContain(
    "Own account (set in the project menu)",
  );
});
