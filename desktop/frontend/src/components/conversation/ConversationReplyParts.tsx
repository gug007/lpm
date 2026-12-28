import { ChevronDown } from "lucide-react";
import type { ReplyDetail } from "../../conversation/replyFooter";
import type { MetaPart, MetaProvider, ReplyMeta } from "../../conversation/replyMeta";
import { LineCounts } from "../LineCounts";
import { Tooltip } from "../ui/Tooltip";
import { ConversationReplyDetails } from "./ConversationReplyDetails";

// In a narrow column the model and level give up room, the model first; the
// short counts and the time keep theirs. One with too little left to read wraps
// under the empty span before it, out of sight, and takes its dot along.
const GIVES: Partial<Record<ReplyDetail, string>> = { model: "shrink-[3]", effort: "shrink" };
const PART = "flex h-5 items-center";

// A run of a reply's details, dots between them. Pointing at it shows them all.
// One that `leads` the line keeps its room, and the run that `follows` gives up
// its own first and keeps the dot before its first detail.
export function ConversationReplyParts({
  parts,
  provider,
  meta,
  leads,
  follows,
  filesOpen,
  filesId,
  onFiles,
}: {
  parts: MetaPart[];
  provider: MetaProvider;
  meta: ReplyMeta;
  leads?: boolean;
  follows?: boolean;
  filesOpen?: boolean;
  filesId?: string;
  onFiles?: () => void;
}) {
  return (
    <Tooltip
      content={<ConversationReplyDetails provider={provider} meta={meta} />}
      side="bottom"
      align="start"
      wide
      delay={500}
      triggerClassName={`flex overflow-hidden pr-1 ${leads ? "shrink-0" : "min-w-0"} ${follows ? "" : "-ml-1"}`}
    >
      {/* Pulled left past its first dot, which cuts it off, short of the files button's edge. */}
      <p
        data-find-skip
        className={`flex min-w-0 items-center whitespace-nowrap text-[11.5px] text-[var(--text-muted)] ${follows ? "" : "-ml-[11px]"}`}
      >
        {parts.map((part) => {
          const gives = GIVES[part.item];
          return (
            <span
              key={part.item}
              className={gives ? `flex h-5 min-w-0 flex-wrap overflow-hidden ${gives}` : "shrink-0"}
            >
              {gives && <span className="h-5" />}
              <span className={gives ? `${PART} min-w-0 max-w-max grow basis-9` : PART}>
                <span aria-hidden="true" className="w-[15px] shrink-0 text-center">
                  ·
                </span>
                {part.item === "files" && onFiles ? (
                  <button
                    type="button"
                    aria-expanded={!!filesOpen}
                    aria-controls={filesOpen ? filesId : undefined}
                    onClick={onFiles}
                    className="-mx-1 flex h-5 items-center gap-1 rounded px-1 hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]"
                  >
                    {part.text}
                    {part.lines && <LineCounts {...part.lines} />}
                    <ChevronDown size={11} aria-hidden="true" className={filesOpen ? "rotate-180" : ""} />
                  </button>
                ) : (
                  <span className="min-w-0 truncate">{part.text}</span>
                )}
              </span>
            </span>
          );
        })}
      </p>
    </Tooltip>
  );
}
