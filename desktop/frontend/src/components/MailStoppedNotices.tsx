import { MailStopped, MailStoppedClose } from "../../bridge/commands";
import { MAIL_STOPPED_EVENT, openMailAccounts, type MailStoppedNotice } from "../mailStopped";
import { allowsChannel } from "../notifications/channels";
import { toast } from "../notifications/toast";
import { useKeptNotices, type KeptNotices } from "../notifications/useKeptNotices";

const STOPPED: KeptNotices<MailStoppedNotice> = {
  event: MAIL_STOPPED_EVENT,
  list: () => MailStopped(),
  idOf: (n) => `mail-stopped-${n.slug ?? ""}-${n.id}`,
  wordsOf: (n) => n.title + n.text,
  show: (n, kept) =>
    toast.error(n.title, {
      ...kept,
      event: "automation",
      description: n.text,
      action: { label: "Open Mail accounts", onClick: () => openMailAccounts(n.slug) },
    }),
  close: (n) => MailStoppedClose(n.id, n.slug),
  allowed: () => allowsChannel("automation", "inApp"),
};

// Says that a mail account automations use stopped listening, until it listens
// again or the person closes it (mail_stopped.rs keeps the list).
export function MailStoppedNotices() {
  useKeptNotices(STOPPED);
  return null;
}
