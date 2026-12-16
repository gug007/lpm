import { create } from "zustand";

// How wide each browser tab shows its page, in the page's own pixels, by tab
// id; a tab not here fills its pane. Kept in sessionStorage like the tabs
// themselves (pageTabs.ts): through a reload, and gone once lpm quits.
const KEY = "lpm.browserWidths";

interface BrowserWidthState {
  widths: Record<string, number>;
  setWidth: (id: string, width: number | null) => void;
}

function load(): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(Object.entries(saved).filter(([, width]) => typeof width === "number" && width > 0));
  } catch {
    return {};
  }
}

function save(widths: Record<string, number>): void {
  try {
    if (Object.keys(widths).length > 0) sessionStorage.setItem(KEY, JSON.stringify(widths));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: a reload then loses them */
  }
}

export const useBrowserWidths = create<BrowserWidthState>((set, get) => ({
  widths: load(),
  setWidth: (id, width) => {
    const { [id]: current, ...rest } = get().widths;
    if ((current ?? null) === width) return;
    const widths = width === null ? rest : { ...rest, [id]: width };
    set({ widths });
    save(widths);
  },
}));
