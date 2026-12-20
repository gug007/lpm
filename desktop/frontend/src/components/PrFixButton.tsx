import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { fixTabs, preferredFixOption, startFix } from "../ciFix";
import type { LaunchpadOption } from "../launchpadAgentActions";
import { fixDescription } from "../prFixWords";
import type { PullRequestMergeInfo } from "../types";
import { FixWithAgentItems } from "./FixWithAgentItems";
import { BTN_PRIMARY_TONE } from "./ui/buttons";
import { ContextMenuShell } from "./ui/ContextMenuShell";

const PART = `flex items-center py-1.5 text-xs font-medium ${BTN_PRIMARY_TONE}`;

/** "Fix with …" for a pull request whose checks fail or that conflicts with its
 *  base: the agent last used for a fix, the others behind the arrow. Nothing
 *  without the Mac's prompt. */
export function PrFixButton({
  info,
  projectName,
  onClose,
}: {
  info: PullRequestMergeInfo;
  projectName: string;
  onClose: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const prompt = info.fixPrompt ?? info.resolvePrompt;
  const tabs = fixTabs(projectName);
  const lead = preferredFixOption(tabs);
  if (!prompt || !lead) return null;

  const several = tabs.flatMap((t) => t.options).length > 1;
  const description = fixDescription(info, 0);
  const fix = (option: LaunchpadOption) => {
    onClose();
    startFix(projectName, option, prompt);
  };

  return (
    <div ref={groupRef} className="flex shrink-0">
      <button
        type="button"
        onClick={() => fix(lead)}
        title={description}
        className={`${PART} px-3 ${several ? "rounded-l-md" : "rounded-md"}`}
      >
        Fix with {lead.label}
      </button>
      {several && (
        <button
          type="button"
          onClick={() => setChoosing((v) => !v)}
          aria-label="Fix with another agent"
          aria-haspopup="menu"
          aria-expanded={choosing}
          title="Fix with another agent"
          className={`${PART} rounded-r-md border-l border-[var(--bg-primary)]/25 px-1.5`}
        >
          <ChevronDown size={12} />
        </button>
      )}
      {choosing && groupRef.current && (
        <ContextMenuShell anchor={groupRef.current} minWidth={200} onClose={() => setChoosing(false)}>
          <FixWithAgentItems projectName={projectName} onFix={fix} description={description} />
        </ContextMenuShell>
      )}
    </div>
  );
}
