import type { ReactNode } from "react";
import { Tooltip } from "../ui/Tooltip";
import { FooterCardTips } from "./FooterCardTips";
import { LessonsBrowseRow } from "./LessonsBrowseRow";

const HOVER_DELAY_MS = 250;
// Wide enough for the row to every lesson to keep its line to itself.
const CARD_WIDTH = 340;

interface FooterCardProps {
  lesson?: ReactNode;
  onNext: () => void;
  onHide: () => void;
  children: ReactNode;
}

// The card a footer tip or lesson shows while the pointer rests on it: its
// lesson row, when it has one, the row to every lesson, then what to do with
// the tips themselves.
export function FooterCard({ lesson, onNext, onHide, children }: FooterCardProps) {
  return (
    <Tooltip
      content={
        <span className="flex flex-col gap-1.5 p-1.5" style={{ width: CARD_WIDTH }}>
          {lesson && (
            <>
              {lesson}
              <span className="-mx-1.5 h-px bg-[var(--border)]" />
            </>
          )}
          <LessonsBrowseRow />
          <span className="-mx-1.5 h-px bg-[var(--border)]" />
          <FooterCardTips onNext={onNext} onHide={onHide} />
        </span>
      }
      side="top"
      align="start"
      wide
      flush
      interactive
      dismissOnClick
      maxWidth={CARD_WIDTH + 2}
      delay={HOVER_DELAY_MS}
    >
      {children}
    </Tooltip>
  );
}
