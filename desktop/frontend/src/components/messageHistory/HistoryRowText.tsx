import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { MatchMark } from "../MatchMark";
import { MessageFileChip } from "../MessageFileChip";
import { MessageImageChip } from "../MessageImageChip";
import { LEAD, rowExcerpt } from "./historyExcerpt";

interface HistoryRowTextProps {
  text: string;
  images: Record<string, string>;
  // The paired computer whose disk the attachments are on.
  slug: string | null;
  search: string;
  isDraft: boolean;
}

// About a letter of the row's 13px text.
const LETTER_PX = 6.5;

// The two lines of a prompt a row shows: how it begins, or what surrounds the
// words searched for when those come further down. Real "[Image #N]" tokens
// (those with a mapped path) are drawn as compact chips matching the composer;
// one the user typed literally stays text.
export function HistoryRowText({ text, images, slug, search, isDraft }: HistoryRowTextProps) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState<{ text: string; search: string; lead: number } | null>(null);
  const lead = near?.text === text && near.search === search ? near.lead : null;
  const { cut, pieces } = useMemo(() => rowExcerpt(text, images, search, lead), [text, images, search, lead]);

  // Which words fit in two lines is known only once they are laid out.
  useLayoutEffect(() => {
    const el = box.current;
    const mark = search && el?.querySelector("mark");
    if (!el || !mark) return;
    if (mark.getBoundingClientRect().top <= el.getBoundingClientRect().bottom - 2) return;
    const fits = Math.min(LEAD, Math.floor((el.clientWidth / LETTER_PX) * 0.8));
    if (lead === null || fits < lead) setNear({ text, search, lead: fits });
  }, [text, search, lead]);

  return (
    <span
      ref={box}
      className="line-clamp-2 whitespace-pre-wrap break-words text-[13px] leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]"
    >
      {isDraft && (
        <span className="mr-1.5 rounded bg-[var(--accent-blue)]/15 px-1 py-px align-[1px] text-[9px] font-semibold uppercase tracking-wide text-[var(--accent-blue)]">
          Draft
        </span>
      )}
      {cut && "… "}
      {pieces.map((piece, i) => {
        if (piece.kind === "file") return <MessageFileChip key={i} path={piece.path} />;
        if (piece.kind === "text") {
          return piece.match ? <MatchMark key={i}>{piece.text}</MatchMark> : <span key={i}>{piece.text}</span>;
        }
        const chip = <MessageImageChip key={i} index={piece.index} path={piece.path} slug={slug} />;
        return piece.match ? <MatchMark key={i}>{chip}</MatchMark> : chip;
      })}
    </span>
  );
}
