import { TriangleAlert } from "lucide-react";
import { bannersOffWords, openNotificationSettings } from "../../bannerTest";
import { useBannersOff } from "../../hooks/useBannersOff";
import { BTN_SECONDARY } from "../ui/buttons";

/** Over the Alerts table while the system keeps lpm's banners off, with the way
 *  to where they're turned on. */
export function BannersOffNotice() {
  const off = useBannersOff();
  if (!off) return null;
  const { title, detail } = bannersOffWords(off);
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-[var(--accent-amber)]/[0.09] px-4 py-2.5">
      <TriangleAlert size={16} strokeWidth={1.8} aria-hidden className="shrink-0 text-[var(--accent-amber-text)]" />
      <span className="min-w-0 flex-[1_1_12rem]">
        <span className="block text-[13px] font-medium text-[var(--text-primary)]">{title}</span>
        <span className="block text-[11px] text-[var(--text-secondary)]">{detail}</span>
      </span>
      <button type="button" onClick={() => void openNotificationSettings()} className={BTN_SECONDARY}>
        System settings
      </button>
    </div>
  );
}
