// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConversationWorking } from "./ConversationWorking";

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
