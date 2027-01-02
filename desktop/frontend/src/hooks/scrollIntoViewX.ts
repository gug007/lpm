export interface ScrollIntoViewMetrics {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  // Position of the target relative to the scroll content's left edge.
  elementLeft: number;
  elementWidth: number;
  // Keeps the target clear of the fade gradients at each edge.
  margin: number;
  // What covers the strip's start besides the gradient: tabs held in place there.
  held?: number;
}

// Returns the scrollLeft that brings the target fully into view, or null when it
// is already visible (clear of the margins) or as near as the strip can scroll,
// so callers can skip scrolling.
export function computeScrollIntoViewLeft({
  scrollLeft,
  scrollWidth,
  clientWidth,
  elementLeft,
  elementWidth,
  margin,
  held = 0,
}: ScrollIntoViewMetrics): number | null {
  const elementRight = elementLeft + elementWidth;
  const visibleLeft = scrollLeft + held + margin;
  const visibleRight = scrollLeft + clientWidth - margin;

  let target = scrollLeft;
  if (elementLeft < visibleLeft) target = elementLeft - held - margin;
  else if (elementRight > visibleRight) target = elementRight - clientWidth + margin;
  const reachable = Math.max(0, Math.min(target, scrollWidth - clientWidth));
  return Math.abs(reachable - scrollLeft) < 1 ? null : reachable;
}
