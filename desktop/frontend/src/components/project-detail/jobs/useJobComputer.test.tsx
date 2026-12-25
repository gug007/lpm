// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { LAST_ZONE } from "../../../hostZone";
import type { PeerClient } from "../../../peer/usePeerState";
import type { JobHost } from "./useJobHost";
import { THIS_COMPUTER, useJobComputer, type JobComputer } from "./useJobComputer";

vi.hoisted(() => {
  process.env.TZ = "Asia/Dubai";
});
vi.mock("../../../../bridge/commands", () => ({}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const UTC = { name: "UTC", offset: 0 };
const server = { id: "host-srv", label: "build-server", slug: "srv", connected: true };
const here = { id: "host-me", label: "This Mac", connected: true };

function computerOf(machines: string[], job: Partial<JobHost>): JobComputer {
  let found!: JobComputer;
  const value: JobHost = {
    host: undefined,
    peer: undefined,
    choices: [here, server],
    myId: "host-me",
    hostId: "host-me",
    setHost: () => {},
    onHost: () => true,
    ...job,
  };
  function Probe() {
    found = useJobComputer(machines, value);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  act(() => root.unmount());
  return found;
}

it("is the first computer listed, else the one it's saved on", () => {
  expect(computerOf([], {})).toBe(THIS_COMPUTER);
  expect(computerOf(["host-me", "host-srv"], {})).toBe(THIS_COMPUTER);
  expect(computerOf(["host-srv", "host-me"], {})).toMatchObject({ slug: "srv", reachable: true });
  expect(computerOf([], { host: "srv", hostId: "host-srv" }).slug).toBe("srv");
});

it("goes by that computer's clock, and doesn't hold a date against one that hasn't told it", () => {
  const told = [here, { ...server, timeZone: UTC }];
  expect(computerOf(["host-srv"], { choices: told })).toMatchObject({
    clock: { machine: "build-server", zone: UTC },
    dateZone: UTC,
  });
  const alike = [here, { ...server, timeZone: { name: "Asia/Dubai", offset: 240 } }];
  expect(computerOf(["host-srv"], { choices: alike }).dateZone).toBeUndefined();
  const older = computerOf(["host-srv"], {});
  expect(older.clock).toBeUndefined();
  expect(older.dateZone).toBe(LAST_ZONE);
});

it("doesn't call a computer unreachable before it knows who it's paired with", () => {
  const loading = { choices: [], myId: "", hostId: "" };
  expect(computerOf(["host-me"], loading)).toMatchObject({ slug: null, reachable: undefined, dateZone: LAST_ZONE });
  expect(computerOf(["host-gone"], {}).reachable).toBe(false);
  const peer = { slug: "srv", alias: "build-server", connected: false } as PeerClient;
  expect(computerOf([], { host: "srv", hostId: "", peer }).reachable).toBe(false);
});
