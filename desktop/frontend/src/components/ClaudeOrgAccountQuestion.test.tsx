// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { useAppStore } from "../store/app";
import { useOrgAccountQuestion } from "../store/orgAccountQuestion";
import type { ProjectInfo } from "../types";
import { ClaudeOrgAccountQuestion } from "./ClaudeOrgAccountQuestion";

let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  useAppStore.setState({
    projects: [
      { name: "web" },
      { name: "web-1", parentName: "web" },
      { name: "web-2", parentName: "web" },
    ] as ProjectInfo[],
  });
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  useOrgAccountQuestion.setState({ question: null });
});

describe("ClaudeOrgAccountQuestion", () => {
  it("names the project picked, and the copies that follow it onto the account", () => {
    useOrgAccountQuestion.setState({
      question: { account: "Acme Team", use: { kind: "project", projectNames: ["web"] }, answer: () => {} },
    });
    act(() => root.render(<ClaudeOrgAccountQuestion />));
    expect(document.querySelector("h3")?.textContent).toBe("Use Acme Team for web and the 2 copies that follow it?");
  });
});
