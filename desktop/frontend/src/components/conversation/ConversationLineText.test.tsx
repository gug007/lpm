// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { ConversationLineText } from "./ConversationLineText";

const render = (node: React.ReactNode) => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const el = document.createElement("div");
  act(() => createRoot(el).render(node));
  return el;
};

const TOKENS = [
  { content: "return", color: "#f00" },
  { content: " " },
  { content: "sum", color: "#0f0" },
  { content: ";" },
];

describe("ConversationLineText", () => {
  it("colours each token, and marks the changed part across tokens in one piece", () => {
    const el = render(<ConversationLineText text="return sum;" tokens={TOKENS} span={[3, 9]} mark="mark" />);
    expect(el.textContent).toBe("return sum;");
    const mark = el.querySelector(".mark")!;
    expect(mark.textContent).toBe("urn su");
    expect([...mark.querySelectorAll("span")].map((s) => [s.textContent, s.style.color])).toEqual([
      ["urn", "#f00"],
      ["su", "#0f0"],
    ]);
  });

  it("shows the plain text when the tokens aren't of it", () => {
    const el = render(<ConversationLineText text="return total;" tokens={TOKENS} mark="mark" />);
    expect(el.innerHTML).toBe("return total;");
  });
});
