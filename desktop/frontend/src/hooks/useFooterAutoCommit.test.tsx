// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "../notifications/types";
import type { AIPicker } from "./useAIPicker";

const mocks = vi.hoisted(() => ({
  files: vi.fn(),
  scan: vi.fn(),
  run: vi.fn(),
  toast: { loading: vi.fn(() => "t1"), warning: vi.fn(), error: vi.fn() },
}));

vi.mock("../../bridge/commands", () => {
  const commands: Record<string, unknown> = {
    GitChangedFiles: mocks.files,
    GitScanSecrets: mocks.scan,
    GitHostInfo: () => Promise.resolve({ kind: "gitlab", host: "gitlab.com", cliFound: true }),
  };
  return new Proxy(commands, {
    has: () => true,
    get: (t, prop: string) => (prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve(null)))),
  });
});
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("../autoCommit", () => ({ autoCommitTitle: () => "Committing", runAutoCommit: mocks.run }));
vi.mock("../notifications/toast", () => ({ toast: mocks.toast }));

import { useAppStore } from "../store/app";
import { useFooterAutoCommit } from "./useFooterAutoCommit";

const ENV = { path: ".env.local", line: 0, rule: "Environment file", masked: "" };
const KEY = { path: "src/pay.ts", line: 12, rule: "Stripe secret key", masked: "sk_live_••••Qx" };
const ai = { aiCLIs: {}, selectedCLI: "claude", selectedModel: "", selectedEffort: "", selectedFast: false } as unknown as AIPicker;

let root: Root;
let auto: ReturnType<typeof useFooterAutoCommit>;
const setBusy = vi.fn();
const refresh = vi.fn();

function Harness({ active }: { active: boolean }) {
  auto = useFooterAutoCommit({ projectName: "saas-app", projectPath: "/p/saas", active, ai, setBusy, refresh });
  return null;
}

const warning = () => {
  const [title, options] = mocks.toast.warning.mock.calls.at(-1)! as [string, ToastOptions];
  return { title, options, review: options.action!, anyway: options.actions![0] };
};
const press = (action: { onClick: () => void }) =>
  act(async () => {
    action.onClick();
    await new Promise((r) => setTimeout(r, 0));
  });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  mocks.files.mockResolvedValue([{ path: ".env.local" }, { path: "src/pay.ts" }]);
  mocks.scan.mockResolvedValue([]);
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness active />));
});

afterEach(() => act(() => root.unmount()));

describe("Auto Commit", () => {
  it("commits every changed file when nothing is found", async () => {
    await act(() => auto.commit(true));
    expect(mocks.scan).toHaveBeenCalledWith("/p/saas", [".env.local", "src/pay.ts"], []);
    expect(mocks.run).toHaveBeenCalledWith(
      expect.objectContaining({ paths: [".env.local", "src/pay.ts"], andPush: true, id: "t1" }),
    );
    expect(mocks.toast.warning).not.toHaveBeenCalled();
  });

  it("stops at a secret and names the file", async () => {
    mocks.scan.mockResolvedValue([ENV]);
    await act(() => auto.commit(true));
    expect(mocks.run).not.toHaveBeenCalled();
    const { title, options, review, anyway } = warning();
    expect(title).toBe("saas-app: not committed");
    expect(options).toMatchObject({
      id: "t1",
      description: "This commit may contain a secret: .env.local (Environment file)",
    });
    expect([review.label, anyway.label]).toEqual(["Review in Commit", "Commit and push anyway"]);

    await press(review);
    expect(auto.reviewing).toBe(true);
  });

  it("goes ahead anyway with what it named, and stops at what came since", async () => {
    mocks.scan.mockResolvedValue([ENV]);
    await act(() => auto.commit(false));
    expect(warning().anyway.label).toBe("Commit anyway");
    mocks.scan.mockResolvedValue([ENV, KEY]);
    await press(warning().anyway);
    expect(mocks.run).not.toHaveBeenCalled();
    expect(warning().options.description).toBe(
      "This commit may contain a secret: src/pay.ts:12 (Stripe secret key)",
    );
    await press(warning().anyway);
    expect(mocks.run).toHaveBeenCalledTimes(1);
  });

  it("commits where an older lpm can't look", async () => {
    mocks.scan.mockRejectedValue("command git_scan_secrets not found");
    await act(() => auto.commit(false));
    expect(mocks.run).toHaveBeenCalledTimes(1);
  });

  it("brings its project on screen to review it", async () => {
    const selectProject = vi.fn();
    useAppStore.setState({ projects: [{ name: "saas-app", root: "/p/saas" }] as never, selectProject });
    mocks.scan.mockResolvedValue([ENV]);
    await act(() => auto.commit(false));
    act(() => root.render(<Harness active={false} />));
    await press(warning().review);
    expect(selectProject).toHaveBeenCalledWith("saas-app");
    expect(auto.reviewing).toBe(true);
  });
});

describe("Auto Create PR", () => {
  it("opens when nothing is found, or there is nothing to commit", async () => {
    await act(() => auto.createPr());
    expect(auto.pr).toMatchObject({ cli: "claude" });
    act(() => auto.closePr());

    mocks.files.mockResolvedValue([]);
    mocks.scan.mockClear();
    await act(() => auto.createPr());
    expect(mocks.scan).not.toHaveBeenCalled();
    expect(auto.pr).not.toBeNull();
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });

  it("stops at a secret first", async () => {
    mocks.scan.mockResolvedValue([ENV]);
    await act(() => auto.createPr());
    expect(auto.pr).toBeNull();
    expect(warning().anyway.label).toBe("Create MR anyway");
    await press(warning().anyway);
    expect(auto.pr).not.toBeNull();
  });
});
