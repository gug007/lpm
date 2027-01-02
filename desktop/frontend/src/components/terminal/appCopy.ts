import type { Terminal } from "@xterm/xterm";
import { runsOpenCode } from "../../openCodePrompt";
import { copyInAgent, copyInOpenCode } from "../../terminal-io";
import { viewportShowsAppCopyHint, viewportShowsOpenCode } from "./appCopyHint";

/** What has the program in `terminalId` copy the text dragged over in its own
 *  screen, or null where asking could stop it or quit it instead. The screen
 *  comes first: a tab can be running something other than what it was opened with,
 *  and OpenCode 1 typed into a shell is known only while it reports a status. */
export function appCopy(
  term: Pick<Terminal, "buffer" | "rows">,
  terminalId: string,
): ((id: string) => Promise<void>) | null {
  if (viewportShowsAppCopyHint(term)) return copyInAgent;
  return viewportShowsOpenCode(term) || runsOpenCode(terminalId) ? copyInOpenCode : null;
}
