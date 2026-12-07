import { startFix } from "../ciFix";
import type { LaunchpadOption } from "../launchpadAgentActions";
import { fixDescription } from "../prFixWords";
import type { PullRequestMergeInfo } from "../types";
import { FixWithAgentItems } from "./FixWithAgentItems";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";

/** Fix with … rows while checks fail, the branch conflicts with its base or
 *  review comments are open: the Mac sends a prompt only then. */
export function PrMergeFixItems({
  info,
  projectName,
  comments,
  commentsPrompt,
  onClose,
}: {
  info: PullRequestMergeInfo;
  projectName: string;
  comments: number;
  commentsPrompt?: string;
  onClose: () => void;
}) {
  const prompt = [info.fixPrompt ?? info.resolvePrompt, comments > 0 ? commentsPrompt : undefined]
    .filter(Boolean)
    .join("\n\n");
  if (!prompt) return null;
  const fix = (option: LaunchpadOption) => {
    onClose();
    startFix(projectName, option, prompt);
  };
  return (
    <>
      <ContextMenuSeparator />
      <FixWithAgentItems projectName={projectName} onFix={fix} description={fixDescription(info, comments)} />
    </>
  );
}
