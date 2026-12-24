import type { ReactNode } from "react";
import { SURFACE } from "../conversationScope";

// The strip an answer's video shows as until it's opened: a still or a mark, what
// it is, and what can be done with it.
export function AnswerVideoTile({
  mark,
  markClassName = "",
  title,
  children,
  actions,
}: {
  mark: ReactNode;
  markClassName?: string;
  title: string;
  /** Under the title. */
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div
      data-find-skip
      className={`mt-2.5 flex h-[72px] w-[460px] max-w-full items-center gap-3 rounded-[14px] py-[9px] pl-[9px] pr-3 leading-normal ${SURFACE}`}
    >
      <div
        className={`relative flex h-[54px] w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg ${markClassName}`}
      >
        {mark}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="truncate text-[13px] font-semibold leading-[18px]">{title}</span>
        {children}
      </div>
      {actions}
    </div>
  );
}
