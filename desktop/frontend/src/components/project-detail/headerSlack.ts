import { NAME_ROOM, readWhole, staysWhole } from "./titleFit";

// The most a computer's trouble takes once the title has given up the names and
// its button's word (titleFit.ts): "Not responding" in the tag, and the button
// as an icon, with the gap before it.
const STATE_ROOM = 84;
const ICON_BUTTON_ROOM = 34;
// The tag's own icon and padding, for a header that hides the project's name
// and so has no tag to grow while all is well.
const TAG_FRAME = 28;

const widthOf = (el: Element | null | undefined) => el?.getBoundingClientRect().width ?? 0;

// What to add to a header's measured overflow so that a computer going quiet
// never moves its buttons to a second row, which would push the page down: the
// title counts as wide as it is with nothing given up and all well, and with
// room kept for the trouble it can't make room for itself. How it looks right
// now doesn't matter.
export function headerSlack(row: HTMLElement, onAnotherComputer: boolean): number {
  const title = row.querySelector<HTMLElement>("[data-title]");
  if (!onAnotherComputer || !title) return 0;
  const now = widthOf(title);
  return readWhole(title, () => {
    const parts = [...title.children].filter((el) => widthOf(el) > 1);
    const end = parts.at(-1)?.getBoundingClientRect().right;
    const padding = parseFloat(getComputedStyle(title).paddingRight) || 0;
    const whole = end === undefined ? 0 : end - title.getBoundingClientRect().left + padding;
    const extra = [...title.querySelectorAll("[data-extra]")].reduce((sum, el) => sum + widthOf(el), 0);
    const name = title.querySelector("[data-project-name]");
    const machine = title.querySelector("[data-machine-name]");
    const nameGives = !name || staysWhole(name.textContent ?? "") ? 0 : Math.max(0, widthOf(name) - NAME_ROOM);
    const room = STATE_ROOM + ICON_BUTTON_ROOM + (machine ? -widthOf(machine) : TAG_FRAME) - nameGives;
    return whole - extra + Math.max(0, room) - now;
  });
}
