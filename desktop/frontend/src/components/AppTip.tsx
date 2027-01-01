import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Lightbulb } from "lucide-react";
import { useSettingsStore } from "../store/settings";
import { FOOTER_LESSONS } from "../footerLessons";
import { hideTips } from "../hideTips";
import { APP_TIPS, shuffledTips } from "./appTips";
import { AppTipItem } from "./AppTipItem";
import { AppTipsModal } from "./AppTipsModal";
import { footerItemAt } from "./tipRotation";

const ROTATE_MS = 9000;

const DEV = import.meta.env.DEV;

const randomSeed = () => Math.floor(Math.random() * 0x7fffffff) || 1;

// rowHeight: set while the footer is top-aligned, so the tip stays centred on
// the first footer row.
export function AppTip({ rowHeight }: { rowHeight?: number }) {
  const dismissed = useSettingsStore((s) => s.appTipsDismissed ?? false);

  const tips = useMemo(() => shuffledTips(APP_TIPS, randomSeed()), []);
  const lessons = useMemo(() => shuffledTips(FOOTER_LESSONS, randomSeed()), []);
  const count = tips.length + lessons.length;

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [fits, setFits] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const slotRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  // How many more tips Next tip may pass over, for one that fits.
  const passes = useRef(0);

  useEffect(() => {
    if (paused || count <= 1) return;
    const id = setTimeout(() => setIndex((i) => i + 1), ROTATE_MS);
    return () => clearTimeout(id);
  }, [paused, count, index]);

  // The footer hands the tip whatever width is left after the action buttons.
  // Show it only when the current tip's natural width fits that slot, so a tip
  // never gets clipped mid-word — a longer one is simply skipped until a
  // shorter one rotates in or the pane widens.
  useLayoutEffect(() => {
    const slot = slotRef.current;
    const content = contentRef.current;
    if (!slot || !content) return;
    const measure = () => {
      const fitting = content.offsetWidth <= slot.clientWidth;
      setFits(fitting);
      return fitting;
    };
    if (measure()) passes.current = 0;
    else if (passes.current > 0) {
      passes.current -= 1;
      setIndex((i) => i + 1);
    }
    const ro = new ResizeObserver(() => void measure());
    ro.observe(slot);
    return () => ro.disconnect();
  }, [index, count, dismissed]);

  const item = footerItemAt(index, tips, lessons);
  if (dismissed || !item) return null;

  const next = () => {
    passes.current = count;
    setIndex((i) => i + 1);
  };
  const hide = () => {
    // The pointer is on the card, which goes without it ever leaving.
    setPaused(false);
    void hideTips();
  };

  return (
    <>
      <div
        ref={slotRef}
        className={rowHeight ? "flex min-w-0 flex-1 items-center overflow-hidden" : "min-w-0 flex-1 overflow-hidden"}
        style={rowHeight ? { height: rowHeight } : undefined}
      >
        <div
          ref={contentRef}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          className={`flex h-6 w-fit items-center gap-2 select-none transition-opacity duration-200 ${
            fits ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          {item.kind === "tip" &&
            (DEV ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                aria-label="Show all tips"
                title="Show all tips"
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[var(--accent-amber)] transition-colors hover:bg-[var(--composer-hover-bg)]"
              >
                <Lightbulb className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[var(--accent-amber)]" />
            ))}
          <AppTipItem item={item} onNext={next} onHide={hide} />
        </div>
      </div>
      {DEV && <AppTipsModal open={showAll} onClose={() => setShowAll(false)} />}
    </>
  );
}
