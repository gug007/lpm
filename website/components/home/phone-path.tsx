"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { trackSeeEverything } from "@/lib/analytics";
import { PhonePathLinks } from "./phone-path-links";
import { useOpenForAnchor } from "./use-open-for-anchor";

// Below md the demo is a video and lpm can't be installed from the device, so
// the page ends at `summary` and the rest waits behind one button. CSS folds
// it, so the first paint already matches and the whole page stays in the HTML
// for search engines; from md up nothing changes.
export function PhonePath({
  summary,
  children,
}: {
  summary: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const regionRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);

  useOpenForAnchor(regionRef, open, setOpen);

  useEffect(() => {
    const region = regionRef.current;
    if (!open || !focusOnOpen.current || !region) return;
    focusOnOpen.current = false;
    region.tabIndex = -1;
    region.addEventListener("blur", () => region.removeAttribute("tabindex"), {
      once: true,
    });
    region.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <div className="md:hidden">
        {summary}
        <div className="flex flex-col items-center gap-6 px-6 pt-5 pb-14">
          {!open && (
            <button
              type="button"
              aria-expanded={false}
              aria-controls={regionId}
              onClick={() => {
                focusOnOpen.current = true;
                setOpen(true);
                trackSeeEverything();
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-gray-300 px-5 text-[15px] font-medium text-gray-700 transition-colors hover:border-gray-400 hover:text-gray-900 dark:border-gray-700 dark:text-gray-300 dark:hover:border-gray-500 dark:hover:text-white"
            >
              See everything lpm does
              <ChevronDown className="h-4 w-4" aria-hidden />
            </button>
          )}
          <PhonePathLinks />
        </div>
      </div>
      <div
        id={regionId}
        ref={regionRef}
        className={open ? "outline-none" : "outline-none max-md:hidden"}
      >
        {children}
      </div>
    </>
  );
}
