import { useEffect } from "react";
import { create } from "zustand";
import { LinkIcon } from "../../bridge/commands";
import type { AboutLink } from "../aboutLinks";
import { measureIconTone, type IconTone } from "../iconTone";

export interface SiteIcon {
  src: string;
  tone: IconTone | null;
}

// Each site's icon as a data URL with how it reads, asked of the app once per
// site a run: null when the site has none, so its letter stays.
interface LinkIconState {
  icons: Record<string, SiteIcon | null>;
  request: (url: string, site: string | null) => void;
}

const asked = new Set<string>();

export const useLinkIcons = create<LinkIconState>((set) => ({
  icons: {},
  request: (url, site) => {
    if (!site || asked.has(site)) return;
    asked.add(site);
    LinkIcon(url)
      .catch(() => null)
      .then(async (src) => (src ? { src, tone: await measureIconTone(src) } : null))
      .then((icon) => set((s) => ({ icons: { ...s.icons, [site]: icon } })));
  },
}));

// While a link is being typed its site changes with each key, so a field asks
// only once the text has rested for `waitMs`.
export function useLinkIcon({ url, site }: AboutLink, waitMs = 0): SiteIcon | null {
  const icon = useLinkIcons((s) => (site ? s.icons[site] ?? null : null));
  const request = useLinkIcons((s) => s.request);
  useEffect(() => {
    if (!waitMs) {
      request(url, site);
      return;
    }
    const timer = setTimeout(() => request(url, site), waitMs);
    return () => clearTimeout(timer);
  }, [url, site, waitMs, request]);
  return icon;
}
