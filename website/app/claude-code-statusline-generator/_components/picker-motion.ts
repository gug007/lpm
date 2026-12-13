export const prefersReducedMotion = () =>
  typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function popIn(element: Element | null | undefined, accent: string) {
  if (!element || prefersReducedMotion()) return;
  element.animate(
    [
      { transform: "scale(0.96)", opacity: 0, borderColor: accent },
      { transform: "scale(1.01)", opacity: 1, borderColor: accent, offset: 0.55 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 240, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
  );
}

export function bump(element: Element | null | undefined) {
  if (!element || prefersReducedMotion()) return;
  element.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }],
    { duration: 180, easing: "ease-out" },
  );
}

export function settle(element: Element | null | undefined, fromY: number) {
  if (!element || !fromY || prefersReducedMotion()) return;
  element.animate([{ transform: `translateY(${fromY}px)` }, { transform: "none" }], {
    duration: 160,
    easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
  });
}
