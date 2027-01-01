import { loopbackPort } from "../../loopback";

const CLEARS = "Signs you out and loads the page again.";

/** What clearing the data of the site at `url` does, or why it can't be done. */
export function clearNote(url: string): { can: boolean; text: string } {
  if (!/^https?:/i.test(url)) return { can: false, text: "The web view can't clear this page's data alone." };
  if (loopbackPort(url) === null) return { can: true, text: CLEARS };
  return { can: true, text: `${CLEARS} All ports of ${new URL(url).hostname} share it.` };
}
