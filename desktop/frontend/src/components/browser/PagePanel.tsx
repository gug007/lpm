import type { ReactNode } from "react";
import type { PageTones } from "./pageTones";

interface PagePanelProps {
  icon: ReactNode;
  title: string;
  text: ReactNode;
  tones: PageTones;
  /** Its buttons. */
  actions: ReactNode;
  /** Between the text and the buttons. */
  children?: ReactNode;
}

/** The page area while there's something to say in place of a page. */
export function PagePanel({ icon, title, text, tones, actions, children }: PagePanelProps) {
  return (
    <div className="absolute inset-0 flex select-none flex-col items-center overflow-y-auto px-6 py-4 text-center">
      <div className="my-auto flex w-full flex-col items-center gap-4">
        <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${tones.badge}`}>
          {icon}
        </div>
        <div role="status" className="flex max-w-full flex-col gap-1.5">
          <span className={`text-[15px] font-semibold tracking-tight [overflow-wrap:anywhere] ${tones.title}`}>{title}</span>
          <span className={`text-xs [overflow-wrap:anywhere] ${tones.sub}`}>{text}</span>
        </div>
        {children}
        <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>
      </div>
    </div>
  );
}
