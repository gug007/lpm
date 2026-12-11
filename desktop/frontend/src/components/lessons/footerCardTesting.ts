import { act } from "react";
import { vi } from "vitest";

// Rests the pointer on a footer tip or lesson until its card is up. Needs fake
// timers.
export async function openFooterCard(trigger: Element) {
  act(() => {
    trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    trigger.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
  });
  await act(async () => vi.advanceTimersByTime(300));
}

export const footerCardButton = (text: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>(".tooltip-in button")].find((b) => b.textContent?.includes(text));
