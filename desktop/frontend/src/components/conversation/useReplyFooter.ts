import {
  replyFooterOf,
  withReplyFooterItem,
  withReplyFooterShow,
  type ReplyFooter,
  type ReplyFooterItem,
  type ReplyFooterShow,
} from "../../conversation/replyFooter";
import { getSettings, saveSettings, useSettingsStore } from "../../store/settings";

export interface ReplyFooterChoice extends ReplyFooter {
  set: (item: ReplyFooterItem, on: boolean) => void;
  setShow: (show: ReplyFooterShow) => void;
  reset: () => void;
  isDefault: boolean;
}

// The reply footer as Settings hold it, and the changes the footer panel makes.
export function useReplyFooter(): ReplyFooterChoice {
  const setting = useSettingsStore((s) => s.replyFooter);
  return {
    ...replyFooterOf(setting),
    set: (item, on) => void saveSettings({ replyFooter: withReplyFooterItem(getSettings().replyFooter, item, on) }),
    setShow: (show) => void saveSettings({ replyFooter: withReplyFooterShow(getSettings().replyFooter, show) }),
    reset: () => void saveSettings({ replyFooter: undefined }),
    isDefault: setting === undefined,
  };
}
