import type { ReactNode } from "react";
import { claudeModelName } from "../../claudeReadback";
import { formatCost, formatDuration } from "../../jobsFormat";
import { metaParts, tokensTitle, turnCost, type MetaProvider, type ReplyMeta } from "../../conversation/replyMeta";
import { clockLabel } from "../../sendLater/time";
import { LineCounts } from "../LineCounts";

const SHOWN_FILES = 6;

// Everything a finished turn came to, for the card its reply's line opens on
// hover: how long it worked, the files it changed, what wrote it, what it took
// and would cost, and when it replied.
export function ConversationReplyDetails({ provider, meta }: { provider: MetaProvider; meta: ReplyMeta }) {
  const turn = meta.turn ?? {};
  const parts = metaParts(provider, meta);
  const part = (item: string) => parts.find((p) => p.item === item);
  const files = meta.files ?? [];
  const cost = turnCost(provider, turn);
  const model = part("model");
  const rows: [string, ReactNode][] = [];
  if (meta.worked !== undefined) rows.push(["Worked", formatDuration(meta.worked)]);
  if (model) {
    const named = provider === "claude" ? claudeModelName(turn.model ?? "") : "";
    rows.push(["Model", named && named !== turn.model ? `${model.text} · ${turn.model}` : model.text]);
  }
  const effort = part("effort");
  const changed = part("files");
  if (effort) rows.push(["Reasoning", effort.text]);
  if (turn.tokens && turn.tokens.outputTokens > 0) rows.push(["Tokens", tokensTitle(turn.tokens)]);
  if (cost !== undefined && cost > 0) rows.push(["Cost", `${formatCost(cost)} at API prices`]);
  if (meta.at !== undefined) rows.push(["Replied", clockLabel(meta.at)]);
  return (
    <div className="flex min-w-[220px] flex-col gap-2 text-[12px]">
      {rows.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-[var(--text-muted)]">{label}</dt>
              <dd className="min-w-0 text-[var(--text-primary)]">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {files.length > 0 && (
        <div className="flex flex-col gap-0.5 border-t border-[var(--border)] pt-2">
          <div className="flex items-center gap-2 text-[var(--text-muted)]">
            {changed?.text} changed
            <LineCounts added={changed?.lines?.added ?? 0} removed={changed?.lines?.removed ?? 0} className="ml-auto font-mono text-[11px]" />
          </div>
          {files.slice(0, SHOWN_FILES).map((file) => (
            <div key={file.path} className="flex min-w-0 items-center gap-2 font-mono text-[11.5px]">
              <span className="min-w-0 truncate text-[var(--text-primary)]">{file.name}</span>
              <LineCounts added={file.added ?? 0} removed={file.removed ?? 0} className="ml-auto shrink-0" />
            </div>
          ))}
          {files.length > SHOWN_FILES && (
            <span className="text-[var(--text-muted)]">and {files.length - SHOWN_FILES} more</span>
          )}
        </div>
      )}
    </div>
  );
}
