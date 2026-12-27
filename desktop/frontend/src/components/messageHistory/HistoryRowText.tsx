import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { MatchMark } from "../MatchMark";
import { MessageFileChip } from "../MessageFileChip";
import { MessageImageChip } from "../MessageImageChip";
import { rowExcerpt, wholePrompt } from "./historyExcerpt";

interface HistoryRowTextProps {
  text: string;
  images: Record<string, string>;
  // The paired computer whose disk the attachments are on.
  slug: string | null;
  search: string;
  isDraft: boolean;
  active: boolean;
  // Drawn whole, up to about twelve lines, the next one half shown to scroll to.
  open: boolean;
  onCut: (cut: boolean) => void;
}

// About a letter of the row's 13px text.
const LETTER_PX = 6.5;
// Fewer letters than this wouldn't say what surrounds a word.
const LEAST_ROOM = 24;

// The two lines of a prompt a row shows: how it begins, or what surrounds the
// words searched for when those come further down. Real "[Image #N]" tokens
// (those with a mapped path) are drawn as compact chips matching the composer;
// one the user typed literally stays text.
export function HistoryRowText({ text, images, slug, search, isDraft, active, open, onCut }: HistoryRowTextProps) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState<{ text: string; search: string; room: number } | null>(null);
  const room = near?.text === text && near.search === search ? near.room : null;
  const excerpt = useMemo(() => rowExcerpt(text, images, search, room), [text, images, search, room]);
  const pieces = useMemo(
    () => (open ? wholePrompt(text, images, search) : excerpt.pieces),
    [open, text, images, search, excerpt],
  );

  // Which words fit in two lines is known only once they are laid out.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || open) return;
    const bottom = el.getBoundingClientRect().bottom - 2;
    const hidden = [...el.querySelectorAll("[data-word]")].some((w) => w.getBoundingClientRect().top >= bottom);
    if (!hidden) return;
    const next = Math.floor(room === null ? (el.clientWidth / LETTER_PX) * 1.6 : room * 0.75);
    if (next >= LEAST_ROOM) setNear({ text, search, room: next });
  }, [text, search, room, open]);

  useLayoutEffect(() => {
    const el = box.current;
    if (el && !open) onCut(excerpt.cut || el.scrollHeight > el.clientHeight + 1);
  }, [excerpt, open, active, onCut]);

  useLayoutEffect(() => {
    const el = box.current;
    const mark = open && el?.querySelector("mark");
    if (!el || !mark) return;
    const below = mark.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
    if (below > 0) el.scrollTop = below + el.clientHeight / 2;
  }, [open]);

  return (
    <span
      ref={box}
      className={`whitespace-pre-wrap break-words text-[13px] leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere] ${
        open ? "block max-h-[223px] w-full overflow-y-auto overscroll-contain pr-[8.5rem]" : "line-clamp-2"
      }`}
    >
      {isDraft && (
        <span className="mr-1.5 rounded bg-[var(--accent-blue)]/15 px-1 py-px align-[1px] text-[9px] font-semibold uppercase tracking-wide text-[var(--accent-blue)]">
          Draft
        </span>
      )}
      {pieces.map((piece, i) => {
        if (piece.kind === "gap") return i === 0 ? "… " : " … ";
        if (piece.kind === "file") return <MessageFileChip key={i} path={piece.path} />;
        const shown =
          piece.kind === "text" ? (
            piece.text
          ) : (
            <MessageImageChip index={piece.index} path={piece.path} slug={slug} />
          );
        return (
          <span key={i} data-word={piece.word || undefined}>
            {piece.match ? <MatchMark>{shown}</MatchMark> : shown}
          </span>
        );
      })}
    </span>
  );
}
