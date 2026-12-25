// What a header's title can give up for room, each whole: the computer's name,
// the project's name down to NAME_ROOM, its button's word for an icon, the SSH
// server's name, the button beside the tag for the tag itself, the SSH tag, and
// only then the project's name however far it takes.
export type TitlePart =
  | "no-machine"
  | "short-name"
  | "icon-button"
  | "no-host"
  | "tag-button"
  | "no-ssh"
  | "any-name";

const PARTS: TitlePart[] = ["no-machine", "short-name", "icon-button", "no-host", "tag-button", "no-ssh", "any-name"];

// While all is well the computer's name is all its tag says, so it outlasts the
// end of a long project name.
const CALM: TitlePart[][] = [
  [],
  ["short-name"],
  ["short-name", "no-machine"],
  ["short-name", "no-machine", "no-host"],
  ["any-name", "no-machine", "no-host"],
];

// With trouble to show, the state is what counts, and the sidebar says whose.
const TROUBLED: TitlePart[][] = [
  [],
  ["no-machine"],
  ["no-machine", "short-name"],
  ["no-machine", "short-name", "icon-button"],
  ["no-machine", "short-name", "icon-button", "no-host"],
  ["no-machine", "short-name", "icon-button", "no-host", "tag-button"],
  ["no-machine", "short-name", "icon-button", "no-host", "tag-button", "no-ssh"],
  ["no-machine", "any-name", "icon-button", "no-host", "tag-button", "no-ssh"],
];

// What a long project name keeps, about ten characters and the "…". The title's
// min-w-[124px] is the same width.
export const NAME_ROOM = 124;

// A name this short has nothing worth cutting.
export const staysWhole = (name: string) => name.length <= 11;

// Gives up as little as it takes for the title to fit, marked on it for its
// parts' styles to follow.
export function fitTitle(title: HTMLElement): void {
  for (const step of title.hasAttribute("data-trouble") ? TROUBLED : CALM) {
    for (const part of PARTS) title.toggleAttribute(`data-${part}`, step.includes(part));
    if (title.scrollWidth <= title.clientWidth + 1) return;
  }
}

// Reads the title as it is with nothing given up, and leaves it as it was.
export function readWhole<T>(title: HTMLElement, read: () => T): T {
  const given = PARTS.filter((part) => title.hasAttribute(`data-${part}`));
  for (const part of given) title.removeAttribute(`data-${part}`);
  const result = read();
  for (const part of given) title.setAttribute(`data-${part}`, "");
  return result;
}
