import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({ PeerState: vi.fn() }));
vi.mock("../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}) }));

import type { main } from "../bridge/models";
import type { PeerClient } from "./peer/usePeerState";
import { ignoresStart, startChoices, startFrom, startNote } from "./worktreeStart";

const branch = (name: string, remote = "") => ({ name, remote, committerDate: 0 }) as main.Branch;
const on = (name: string, more = {}) => ({ branch: name, detached: false, behind: 0, ...more });
const feat = on("feat/billing-flow");
const names = (list: main.Branch[]) => list.map((b) => (b.remote ? `${b.remote}/${b.name}` : b.name));

describe("startChoices", () => {
  it("leads with the branch you're on and the default one, and offers origin's where it is ahead", () => {
    const branches = [branch("fix"), branch("main"), branch("feat/billing-flow"), branch("theirs", "origin")];
    expect(names(startChoices(branches, feat, "main", { main: 4, fix: 0 }))).toEqual([
      "feat/billing-flow",
      "main",
      "origin/main",
      "fix",
      "origin/theirs",
    ]);
  });
});

describe("startFrom", () => {
  it("is nothing picked for the branch you're on, but not for a remote's or a detached one", () => {
    expect(startFrom(branch("main"), on("main"))).toBeNull();
    expect(startFrom(branch("main", "origin"), on("main"))).not.toBeNull();
    expect(startFrom(branch("a1b2c3d"), on("a1b2c3d", { detached: true }))).not.toBeNull();
  });
});

describe("startNote", () => {
  const choices = [branch("feat/billing-flow"), branch("main")];
  const line = (more: Partial<Parameters<typeof startNote>[0]>) =>
    startNote({ status: feat, from: null, choices, defaultBranch: "main", behind: {}, ...more });
  const note = (more: Partial<Parameters<typeof startNote>[0]>) => {
    const { text, behind = "", rest = "" } = line(more);
    return text + behind + rest;
  };

  it("says what comes along from where the project is", () => {
    expect(note({})).toBe("The branch you're on, so its commits come along. Pick main for separate work.");
    expect(note({ choices: [branch("feat/billing-flow"), branch("main", "origin")] })).toContain(
      "Pick origin/main for separate work.",
    );
    expect(note({ choices: [branch("feat/billing-flow")] })).toBe("The branch you're on, so its commits come along.");
    expect(note({ status: on("main") })).toBe("The branch you're on.");
    expect(note({ status: on("main", { behind: 3 }) })).toBe("The branch you're on, 3 behind origin.");
    expect(note({ status: on("a1b2c3d", { detached: true }) })).toBe(
      "The commit you're on, which is on no branch. Pick main for separate work.",
    );
    expect(note({ choices: [] })).toMatch(/^Nothing is committed here yet/);
  });

  it("says where a picked branch starts it", () => {
    expect(note({ from: branch("main") })).toBe("Starts from main's last commit, not from feat/billing-flow.");
    expect(note({ from: branch("main"), behind: { main: 12 } })).toBe(
      "Starts from main's last commit here, 12 behind origin/main.",
    );
    expect(note({ from: branch("main", "origin") })).toBe(
      "Starts from the last commit fetched from origin, not from feat/billing-flow.",
    );
  });
});

describe("starting from origin's branch instead", () => {
  const choices = [branch("feat/billing-flow"), branch("main")];
  const line = (more: Partial<Parameters<typeof startNote>[0]>) =>
    startNote({ status: feat, from: null, choices, defaultBranch: "main", behind: {}, ...more });
  const latest = (more: Partial<Parameters<typeof startNote>[0]>) => {
    const b = line(more).latest;
    return b && names([b])[0];
  };

  it("is offered where the branch picked is behind it", () => {
    expect(latest({ status: on("main", { behind: 1 }), behind: { main: 1 } })).toBe("origin/main");
    expect(latest({ from: branch("main"), behind: { main: 12 } })).toBe("origin/main");
    const mine = { behind: { "feat/billing-flow": 2 } };
    expect(latest(mine)).toBe("origin/feat/billing-flow");
    expect(line(mine)).toMatchObject({
      behind: "2 behind origin",
      rest: ", so its commits come along. Pick main for separate work.",
    });
  });

  it("isn't for one that is level, has none there, or is origin's already", () => {
    expect(latest({ status: on("main"), behind: { main: 0 } })).toBeUndefined();
    expect(latest({ status: on("main", { behind: 3 }) })).toBeUndefined();
    expect(latest({ from: branch("main", "origin"), behind: { main: 12 } })).toBeUndefined();
  });
});

describe("ignoresStart", () => {
  const peer = (more: Partial<PeerClient>) => ({ slug: "aaaaaaaa", alias: "Studio", connected: true, ...more }) as PeerClient;

  it("names a connected computer whose lpm is older", () => {
    const there = ["app", "peer-aaaaaaaa-app"];
    expect(ignoresStart(there, [peer({})])).toBe("Studio");
    expect(ignoresStart(there, [peer({ supportsWorktreeFrom: true })])).toBeNull();
    expect(ignoresStart(["app"], [peer({})])).toBeNull();
    expect(ignoresStart(there, [])).toBeNull();
  });
});
