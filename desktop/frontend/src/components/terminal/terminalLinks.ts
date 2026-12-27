import type { ILinkHandler } from "@xterm/xterm";
import type { ILinkProviderOptions } from "@xterm/addon-web-links";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { openTerminalLink } from "../terminal-utils";
import type { PrintedPath } from "./pathLinkProvider";

/** What a link in a terminal's output points at. */
export type OutputLink = { kind: "web"; url: string } | { kind: "path"; path: PrintedPath };

/** Where the web addresses in a terminal's output can open. */
export interface PageOpeners {
  // Absent where lpm has no Browser tab to show a page in.
  inLpm?: (url: string) => void;
  outside: (url: string) => void;
}

export const OUTSIDE_ONLY: PageOpeners = { outside: (url) => BrowserOpenURL(url) };

const WEB_URL = /^https?:\/\//i;

// The link under the pointer, for the right-click menu to open with. xterm works
// out which that is on hover, whole even where it wraps over rows.
export class HoveredLink {
  current: OutputLink | null = null;

  over(link: OutputLink): void {
    this.current = link;
  }

  left(): void {
    this.current = null;
  }

  private readonly overWeb = (_e: MouseEvent, url: string) => {
    if (WEB_URL.test(url)) this.over({ kind: "web", url });
  };

  /** For the addresses printed in the output. */
  readonly web: ILinkProviderOptions = { hover: this.overWeb, leave: () => this.left() };

  /** For links a program marks itself (OSC 8), under words of its choosing. */
  readonly marked: ILinkHandler = { activate: openTerminalLink, hover: this.overWeb, leave: () => this.left() };

  /** For file paths printed in the output. */
  readonly path = { onHover: (path: PrintedPath) => this.over({ kind: "path", path }), onLeave: () => this.left() };
}
