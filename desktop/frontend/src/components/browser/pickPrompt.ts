// What browser_pick.rs hands back for a pick on a browser tab's page.
export interface BrowserPickComponent {
  framework: string;
  names: string[];
  file: string | null;
  line: number | null;
}

export interface BrowserPick {
  kind: "element" | "area";
  url: string;
  title: string;
  tag: string | null;
  selector: string | null;
  text: string | null;
  html: string | null;
  component: BrowserPickComponent | null;
  rect: { x: number; y: number; width: number; height: number };
  viewport: { width: number; height: number; scrollX: number; scrollY: number };
  // Base64 PNG of the picked rect, when the engine could take one.
  image: string | null;
}

/** The token the picture of the `at`th pick goes under, counted from 1. */
export const pickImageToken = (at: number): string => `[Image #${at}]`;

function componentLine(c: BrowserPickComponent): string | null {
  const [name, ...owners] = c.names;
  const where = c.file ? `${c.file}${c.line ? `:${c.line}` : ""}` : "";
  if (!name && !where) return null;
  const who = name ? `${[name, ...owners].join(" in ")} (${c.framework})` : c.framework;
  return where ? `${who}, ${where}` : who;
}

function boxLine(pick: BrowserPick): string {
  const { rect: r, viewport: v } = pick;
  return `${Math.round(r.width)}×${Math.round(r.height)} at (${Math.round(r.x)}, ${Math.round(r.y)}) in a ${Math.round(v.width)}×${Math.round(v.height)} viewport`;
}

/** The picks as blocks for the agent's input, ending on a blank line so what is
 *  typed next reads as the request about them. Several are numbered as they
 *  were on the page. `pictured` has the numbers of those with a picture, which
 *  lead with the token it's attached under. */
export function pickPromptText(picks: BrowserPick[], pictured: ReadonlySet<number>): string {
  return picks.map((pick, i) => pickBlock(pick, i + 1, picks.length > 1, pictured.has(i + 1))).join("");
}

function pickBlock(pick: BrowserPick, at: number, numbered: boolean, withImage: boolean): string {
  const lines: string[] = [];
  if (withImage) lines.push(pickImageToken(at));
  const number = numbered ? `${at}. ` : "";
  const component = pick.component ? componentLine(pick.component) : null;
  if (pick.kind === "area") {
    lines.push(`${number}Area picked in the browser on ${pick.url}`);
    lines.push(`- Box: ${boxLine(pick)}`);
    if (pick.selector) lines.push(`- Around: ${pick.selector}`);
    if (component) lines.push(`- Component: ${component}`);
  } else {
    lines.push(`${number}Element picked in the browser on ${pick.url}`);
    const tag = pick.html ?? (pick.tag ? `<${pick.tag}>` : null);
    if (tag) lines.push(`- Element: ${tag}${pick.text ? ` "${pick.text}"` : ""}`);
    if (pick.selector) lines.push(`- Selector: ${pick.selector}`);
    if (component) lines.push(`- Component: ${component}`);
    lines.push(`- Box: ${boxLine(pick)}`);
  }
  return `${lines.join("\n")}\n\n`;
}
