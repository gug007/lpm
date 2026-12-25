import { GlobeIcon } from "../icons";
import type { PageTones } from "./pageTones";

/** In a page's place while it's out of sight: its site's name. */
export function ParkedPage({ site, tones }: { site: string; tones: PageTones }) {
  return (
    <div className={`pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center gap-3 ${tones.sub}`}>
      <div className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${tones.badge} [&>svg]:h-6 [&>svg]:w-6`}>
        <GlobeIcon />
      </div>
      <span className={`text-xs font-medium tracking-wide ${tones.title}`}>{site || "New tab"}</span>
    </div>
  );
}
