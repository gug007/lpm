// What a finished turn's reply shows under it: which of its buttons and which
// details, and when the row is up. One choice for every conversation; More
// always stays, since it holds the rest and the way back here.

export const REPLY_BUTTONS = ["copy", "read", "video", "quote", "fork", "pin"] as const;
export const REPLY_DETAILS = ["worked", "files", "model", "effort", "tokens", "cost", "time"] as const;
export const REPLY_FOOTER_SHOWS = ["always", "hover", "latest"] as const;

export type ReplyButton = (typeof REPLY_BUTTONS)[number];
export type ReplyDetail = (typeof REPLY_DETAILS)[number];
export type ReplyFooterItem = ReplyButton | ReplyDetail;
export type ReplyFooterShow = (typeof REPLY_FOOTER_SHOWS)[number];

/** As saved: only what differs from the defaults, so a default changed later
 *  reaches everyone who never touched that item. */
export interface ReplyFooterSetting {
  items?: Partial<Record<ReplyFooterItem, boolean>>;
  show?: ReplyFooterShow;
}

export interface ReplyFooter {
  shown: Record<ReplyFooterItem, boolean>;
  show: ReplyFooterShow;
}

const ITEMS: readonly ReplyFooterItem[] = [...REPLY_BUTTONS, ...REPLY_DETAILS];

// What a turn took and would cost matters to whoever watches spend, and is
// noise to everyone else. Pin is under More until it's wanted in the row.
const OFF_BY_DEFAULT: readonly ReplyFooterItem[] = ["pin", "tokens", "cost"];

export const REPLY_FOOTER_LABEL: Record<ReplyFooterItem, string> = {
  copy: "Copy",
  read: "Read aloud",
  video: "Explain in a video",
  quote: "Quote in reply",
  fork: "Fork session",
  pin: "Pin",
  worked: "Time worked",
  files: "Files changed",
  model: "Model",
  effort: "Reasoning level",
  tokens: "Tokens",
  cost: "Cost",
  time: "Time",
};

export const REPLY_FOOTER_SHOW_LABEL: Record<ReplyFooterShow, string> = {
  always: "Always",
  hover: "On hover",
  latest: "Latest reply",
};

export const REPLY_FOOTER_SHOW_NOTE: Record<ReplyFooterShow, string> = {
  always: "Shows under every reply.",
  hover: "Hidden until the pointer is over a reply.",
  latest: "Under the newest reply. Point at an older one to see its row.",
};

const isItem = (v: string): v is ReplyFooterItem => (ITEMS as readonly string[]).includes(v);
const isShow = (v: unknown): v is ReplyFooterShow =>
  typeof v === "string" && (REPLY_FOOTER_SHOWS as readonly string[]).includes(v);

export const defaultShown = (item: ReplyFooterItem) => !OFF_BY_DEFAULT.includes(item);

export function replyFooterOf(setting: ReplyFooterSetting | undefined): ReplyFooter {
  const shown = Object.fromEntries(
    ITEMS.map((item) => [item, setting?.items?.[item] ?? defaultShown(item)]),
  ) as Record<ReplyFooterItem, boolean>;
  return { shown, show: setting?.show ?? "always" };
}

/** What a settings file holds, kept to known items that differ from their
 *  default; undefined when nothing does. */
export function normalizeReplyFooter(raw: unknown): ReplyFooterSetting | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { items, show } = raw as Record<string, unknown>;
  const kept: Partial<Record<ReplyFooterItem, boolean>> = {};
  if (items && typeof items === "object") {
    for (const [item, on] of Object.entries(items)) {
      if (isItem(item) && typeof on === "boolean" && on !== defaultShown(item)) kept[item] = on;
    }
  }
  const setting: ReplyFooterSetting = {};
  if (Object.keys(kept).length > 0) setting.items = kept;
  if (isShow(show) && show !== "always") setting.show = show;
  return setting.items || setting.show ? setting : undefined;
}

export function withReplyFooterItem(
  setting: ReplyFooterSetting | undefined,
  item: ReplyFooterItem,
  on: boolean,
): ReplyFooterSetting | undefined {
  return normalizeReplyFooter({ ...setting, items: { ...setting?.items, [item]: on } });
}

export function withReplyFooterShow(
  setting: ReplyFooterSetting | undefined,
  show: ReplyFooterShow,
): ReplyFooterSetting | undefined {
  return normalizeReplyFooter({ ...setting, show });
}

/** Whether a reply's row waits for the pointer: always so "On hover", and for
 *  every reply but the newest under "Latest reply". */
export const footerWaits = (show: ReplyFooterShow, latest: boolean) =>
  show === "hover" || (show === "latest" && !latest);
