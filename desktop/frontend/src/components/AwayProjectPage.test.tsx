// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PeerClient } from "../peer/usePeerState";
import type { ProjectInfo } from "../types";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { rememberPeerProjects } from "../peer/awayProjects";
import { AwayProjectPage } from "./AwayProjectPage";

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

const peer = (connected: boolean): PeerClient => ({
  slug: "aaaaaaaa",
  alias: "Mac Studio",
  host: "10.0.0.2",
  port: 8766,
  enabled: true,
  connected,
});
const show = (connected: boolean) =>
  act(() => root.render(<AwayProjectPage project="peer-aaaaaaaa-web" peer={peer(connected)} />));

it("offers the way back while the computer is away", () => {
  show(false);
  expect(container.textContent).toContain("Mac Studio disconnected");
});

it("says a project was removed there once the computer is back without it", () => {
  rememberPeerProjects("aaaaaaaa", [{ name: "peer-aaaaaaaa-api", root: "/r" } as ProjectInfo]);
  show(true);
  expect(container.textContent).toContain("web isn't on Mac Studio any more");
  expect(container.textContent).not.toContain("disconnected");
});
