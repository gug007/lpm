import { HeldNewsRows } from "./components/HeldNewsRows";
import { toast } from "./notifications/toast";
import type { ToastAction } from "./notifications/types";
import { openAgentNews } from "./openAgentNews";
import { useAppStore } from "./store/app";
import { GLOBAL_TERMINALS_KEY } from "./terminals";

/** One thing quiet hours held back (quiethours/held.rs). */
export interface HeldNews {
  title: string;
  /** What happened, on one line. */
  text: string;
  /** Set on an agent's news: its project, and its tab where that is still known. */
  project?: string;
  pane?: string;
  /** The agent's status it told of. */
  value?: string;
}

export interface QuietHoursOver {
  title?: string;
  lines?: string[];
  /** The same news one by one, those that need you first. */
  items?: HeldNews[];
}

const TOAST_ID = "quiet-hours-over";
const NAMED = 3;

/** The way to an agent the news is about; undefined where there is none. A tab
 *  that has gone leaves its project to open. */
function openerOf({ project, pane = "" }: HeldNews): (() => void) | undefined {
  if (!project) return undefined;
  const { projects } = useAppStore.getState();
  if (project !== GLOBAL_TERMINALS_KEY && !projects.some((p) => p.name === project)) return undefined;
  return () => openAgentNews(project, pane);
}

/** What quiet hours held, until it's closed: each agent's news a row that opens
 *  its tab. One thing on its own shows as it would have then. */
export function showQuietHoursOver({ title, lines = [], items = [] }: QuietHoursOver, all = false): void {
  if (!title) return;
  if (items.length < 2) {
    const [news] = items;
    const open = news && openerOf(news);
    const action: ToastAction | undefined = open && { label: news.pane ? "Open tab" : "Open project", onClick: open };
    toast.info(title, {
      id: TOAST_ID,
      description: lines.map((line, i) => <div key={i}>{line}</div>),
      action,
      duration: Infinity,
    });
    return;
  }
  const rows = (all ? items : items.slice(0, NAMED)).map((news) => ({ ...news, open: openerOf(news) }));
  const more = items.length - rows.length;
  toast.info(title, {
    id: TOAST_ID,
    content: <HeldNewsRows rows={rows} />,
    cancel:
      more > 0
        ? { label: `Show ${more} more`, onClick: () => showQuietHoursOver({ title, items }, true), staysOpen: true }
        : undefined,
    duration: Infinity,
  });
}
