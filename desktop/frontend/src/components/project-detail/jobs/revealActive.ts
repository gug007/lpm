/** A ref for a menu's scrolling list: it opens with the picked row in view. */
export function revealActive(el: HTMLElement | null) {
  el?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
}
