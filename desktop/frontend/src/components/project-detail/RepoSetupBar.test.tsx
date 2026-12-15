// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RepoSetup, ServiceInfo } from "../../types";

const mocks = vi.hoisted(() => ({ offer: vi.fn(), add: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("../../../bridge/commands", () => ({ RepoSetupOffer: mocks.offer, AddRepoSetup: mocks.add }));
vi.mock("../../notifications/toast", () => ({ toast: { success: mocks.success, error: mocks.error } }));

import { RepoSetupBar } from "./RepoSetupBar";

const OFFER: RepoSetup = {
  file: "solo.yml",
  tool: "Solo",
  services: [
    { name: "storybook", cmd: "npm run storybook", cwd: "", port: 6006, env: {} },
    { name: "worker", cmd: "bundle exec sidekiq", cwd: "api", port: null, env: {} },
  ],
};
const WEB = [{ name: "web", cmd: "npm run dev", cwd: "" }] as ServiceInfo[];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const mock of Object.values(mocks)) mock.mockReset();
  localStorage.clear();
});

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);

async function show(services = WEB) {
  await act(async () => root.render(<RepoSetupBar projectName="portal" services={services} />));
}

describe("RepoSetupBar", () => {
  it("asks before adding what another tool's file runs, and lists it", async () => {
    mocks.offer.mockResolvedValue(OFFER);
    await show();
    expect(mocks.offer).toHaveBeenCalledWith("portal");
    expect(container.textContent).toContain("This folder has Solo's solo.yml. Add the 2 services it runs?");
    act(() => button("Review")!.click());
    expect(container.textContent).toContain("bundle exec sidekiq in api/");
    expect(container.textContent).toContain("port 6006");
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it("adds them when told to and says what it added", async () => {
    mocks.offer.mockResolvedValue(OFFER);
    mocks.add.mockResolvedValue(["storybook", "worker"]);
    await show();
    await act(async () => button("Add 2 services")!.click());
    expect(mocks.add).toHaveBeenCalledWith("portal");
    expect(mocks.success).toHaveBeenCalledWith("Added 2 services from solo.yml: storybook, worker");
    expect(container.textContent).toBe("");
  });

  it("stays away after Not now, for that project and file", async () => {
    mocks.offer.mockResolvedValue(OFFER);
    await show();
    act(() => button("Not now")!.click());
    expect(container.textContent).toBe("");
    await show([...WEB, { name: "api", cmd: "go run .", cwd: "api" } as ServiceInfo]);
    expect(mocks.offer).toHaveBeenCalledTimes(2);
    expect(container.textContent).toBe("");
  });

  it("shows nothing when there's nothing to offer or the host can't say", async () => {
    mocks.offer.mockResolvedValue(null);
    await show();
    expect(container.textContent).toBe("");
    mocks.offer.mockRejectedValue("unknown command");
    await show([]);
    expect(container.textContent).toBe("");
  });

  it("shows what it was given instead only once the folder turns out to have no such file", async () => {
    let answer: (offer: RepoSetup | null) => void = () => undefined;
    mocks.offer.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await act(async () =>
      root.render(<RepoSetupBar projectName="portal" services={WEB} otherwise={<p>No services found.</p>} />),
    );
    expect(container.textContent).toBe("");
    await act(async () => answer(null));
    expect(container.textContent).toBe("No services found.");
  });

  it("offers the other tool's file in place of what it was given", async () => {
    mocks.offer.mockResolvedValue(OFFER);
    await act(async () =>
      root.render(<RepoSetupBar projectName="portal" services={WEB} otherwise={<p>No services found.</p>} />),
    );
    expect(container.textContent).not.toContain("No services found.");
    expect(container.textContent).toContain("solo.yml");
  });
});
