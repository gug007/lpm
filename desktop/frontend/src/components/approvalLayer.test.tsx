// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  PeerState: vi.fn(),
  PeerHostRespondPairing: vi.fn(),
  PeerAgentRequests: vi.fn(),
  PeerAgentAnswer: vi.fn(),
}));
vi.mock("../../bridge/commands", () => mocks);
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { AgentFilesApproval } from "./AgentFilesApproval";
import { PairRequestDialog } from "./connections/PairRequestDialog";
import { Modal } from "./ui/Modal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.PeerState.mockResolvedValue({ host: { pairRequests: [{ id: "r1", name: "Studio", sas: "445985" }] } });
  mocks.PeerAgentRequests.mockResolvedValue([
    { id: "a1", kind: "run", peer: "Studio", command: "npm test", projectGrant: false, tabGrant: false },
  ]);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const layerOf = (text: string) => {
  const overlay = [...document.querySelectorAll("[data-modal-overlay]")].find((el) => el.textContent?.includes(text));
  return Number(/z-\[(\d+)\]/.exec(overlay?.className ?? "")?.[1]);
};

async function show(node: ReactNode) {
  await act(async () => root.render(node));
  await act(async () => {});
}

describe("a question another machine is waiting on", () => {
  it.each([
    ["a pairing request", <PairRequestDialog key="q" />, "Let Studio control"],
    ["an agent's command", <AgentFilesApproval key="q" />, "npm test"],
  ])("shows %s above a dialog that is already open", async (_name, question, words) => {
    await show(
      <>
        <Modal open onClose={() => {}} zIndexClassName="z-[120]">
          Open dialog
        </Modal>
        {question}
      </>,
    );
    expect(layerOf(words)).toBeGreaterThan(layerOf("Open dialog"));
  });
});
