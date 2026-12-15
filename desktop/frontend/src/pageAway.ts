/** Mark the page `data-away` while its window is hidden, so stylesheets can
 *  stop animations nobody sees (agentWorking.css). */
export function initPageAway(): void {
  const mark = () => document.documentElement.toggleAttribute("data-away", document.hidden);
  mark();
  document.addEventListener("visibilitychange", mark);
}
