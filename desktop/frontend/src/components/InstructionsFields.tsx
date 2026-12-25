import type { ComponentProps, ReactNode } from "react";
import { EditorSaveBar } from "./EditorSaveBar";
import { CARD_CLASS } from "./ui/fields";

// An instructions editor's fields in one card that scrolls once they outgrow
// the page, over a save row that is always in view.
export function InstructionsFields({
  children,
  ...saveBar
}: { children: ReactNode } & ComponentProps<typeof EditorSaveBar>) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className={`${CARD_CLASS} mt-4 min-h-0 scroll-py-3 divide-y divide-[var(--border)] overflow-y-auto`}
      >
        {children}
      </div>
      <EditorSaveBar {...saveBar} />
      {/* Notifications keep above where the save row sits under a long text. */}
      <div
        data-toast-floor
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-11"
      />
    </div>
  );
}
