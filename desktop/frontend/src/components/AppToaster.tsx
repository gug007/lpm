import { useRef } from "react";
import { Toaster } from "sonner";
import { useToastOffset } from "../hooks/useToastOffset";
import { ToastStackChip } from "../notifications/ToastStackChip";
import { useInlineBox } from "../store/overlay";
import { FOOTER_TOASTER_ID, FOOTER_TOASTER_OFFSET } from "../toasterOffset";

export function AppToaster({ theme, dockInset }: { theme: "light" | "dark"; dockInset: number }) {
  const offset = useToastOffset(dockInset);
  const box = useRef<HTMLDivElement>(null);
  useInlineBox(box);
  return (
    <div ref={box} className="contents">
      <Toaster position="bottom-right" theme={theme} offset={offset} />
      <Toaster id={FOOTER_TOASTER_ID} position="bottom-left" theme={theme} offset={FOOTER_TOASTER_OFFSET} />
      <ToastStackChip offset={offset} />
    </div>
  );
}
