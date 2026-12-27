import { sendTerminalInput, shellQuote } from "../../terminal-io";
import { wslDistroOf } from "../../wslPath";

const slashed = (path: string) => path.trim().replace(/[\\/]+$/, "").replace(/\\/g, "/");

/** Whether `folder` is `root` or inside it. */
export function isIn(folder: string, root: string): boolean {
  const [inner, outer] = [slashed(folder), slashed(root)];
  // Windows and macOS spell the same folder in either case.
  return `${inner}/`.toLowerCase().startsWith(`${outer}/`.toLowerCase());
}

/** `root` as a shell started in `startedIn` knows it: one inside WSL sees its
 *  distro's own files, and Windows' drives under /mnt. Null when it can't get there. */
export function asShellSees(root: string, startedIn: string): string | null {
  const distro = wslDistroOf(startedIn);
  if (!distro) return root;
  const path = slashed(root);
  if (wslDistroOf(root) === distro) return `/${path.split("/").filter(Boolean).slice(path.startsWith("//?/") ? 4 : 2).join("/")}`;
  const drive = /^([A-Za-z]):(.*)$/.exec(path);
  return drive ? `/mnt/${drive[1].toLowerCase()}${drive[2]}` : null;
}

// Clears what is typed at the prompt first, so it isn't run as part of the line.
const CLEAR_LINE = "\x15";

export function goToFolder(terminalId: string, folder: string): Promise<void> {
  return sendTerminalInput(terminalId, `${CLEAR_LINE}cd ${shellQuote(folder)}\r`);
}
