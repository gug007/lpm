// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentHeld } from "../../conversation/agentHeld";
import { ConversationWorking } from "./ConversationWorking";

const held = vi.hoisted(() => ({ current: null as AgentHeld | null }));
const watched = vi.hoisted(() => vi.fn());
vi.mock("../../conversation/useAgentHeld", () => ({
  useAgentHeld: (terminalId: string | undefined, watching: boolean) => {
    watched(terminalId, watching);
    return watching && terminalId ? held.current : null;
  },
}));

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
});

describe("ConversationWorking", () => {
  it("names the verb once and lights its letters one after another", () => {
    act(() =>
      root.render(
        <ConversationWorking
          status={{ state: "working", since: null }}
          agent="claude"
          activity={{ verb: "Reading", subject: "App.tsx" }}
        />,
      ),
    );

    expect(container.querySelector(".sr-only")?.textContent).toBe("Reading");
    const letters = [...container.querySelectorAll<HTMLElement>(".conversation-wave")];
    expect(letters.map((letter) => letter.textContent).join("")).toBe("Reading");
    expect(letters[0].closest("[aria-hidden='true']")).not.toBeNull();
    const delays = letters.map((letter) => parseFloat(letter.style.animationDelay));
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(delays[1]).toBeGreaterThan(delays[0]);
  });

  it("says why and when Claude tries a failed request again, in place of working", () => {
    held.current = { kind: "retry", reason: "500 Internal server error", secs: 64, attempt: 5, of: 10 };
    const draw = (agent: "claude" | "codex", verb?: string) =>
      act(() =>
        root.render(
          <ConversationWorking
            status={{ state: "working", since: null }}
            agent={agent}
            activity={verb ? { verb } : null}
            terminalId="t"
          />,
        ),
      );
    draw("claude");
    expect(container.textContent).toBe("Retrying500 Internal server error· in 1m 4s· attempt 5 of 10");
    draw("claude", "Running");
    expect(watched.mock.lastCall).toEqual(["t", false]);
    draw("codex");
    expect(watched.mock.lastCall).toEqual(["t", false]);
  });

  it("says what the turn has written so far, as the terminal does, once there's a count", () => {
    const draw = (tokens?: number) =>
      act(() =>
        root.render(
          <ConversationWorking status={{ state: "working", since: null }} agent="claude" activity={null} tokens={tokens} />,
        ),
      );
    draw(7140);
    expect(container.textContent).toMatch(/Working.*· ↓ 7\.1k tokens$/);
    draw(undefined);
    expect(container.textContent).not.toContain("tokens");
  });
});
