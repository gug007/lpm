import { useEffect, useState } from "react";
import { ListAllJobs } from "../../bridge/commands";
import type { JobInfo } from "../jobsFormat";
import { usePeerState } from "../peer/usePeerState";
import { telegramLossText, telegramSenders } from "../telegramLoss";
import { ConfirmDialog } from "./ui/ConfirmDialog";

// Asked before lpm forgets a machine's Telegram bot (`host`, null for this
// one): getting it back takes its token and every chat added again.
export function TelegramDisconnectDialog({
  host,
  bot,
  chats,
  zIndexClassName,
  onCancel,
  onConfirm,
}: {
  host: string | null;
  bot: string;
  chats: number;
  zIndexClassName?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { state } = usePeerState();
  const [rows, setRows] = useState<JobInfo[] | null>(null);
  const syncing = state.peers.filter((p) => p.autoSync && (host === null || p.slug === host));

  useEffect(() => {
    let live = true;
    ListAllJobs().then(
      (list: unknown) => live && setRows(Array.isArray(list) ? (list as JobInfo[]) : null),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);

  const hosts = [host, ...(host === null ? syncing.map((p) => p.slug) : [])];
  const theirs = rows?.filter((row) => hosts.includes(row.host ?? null)) ?? [];
  // One that's off and hasn't listed any may still have some.
  const unheard = state.peers.some(
    (p) => hosts.includes(p.slug) && !p.connected && !theirs.some((row) => row.host === p.slug),
  );
  const jobs = rows && !unheard ? telegramSenders(theirs) : null;

  return (
    <ConfirmDialog
      open
      title="Disconnect Telegram?"
      body={telegramLossText({ bot, chats, synced: syncing.length > 0, jobs })}
      confirmLabel="Disconnect"
      variant="destructive"
      widthClassName="w-[380px]"
      zIndexClassName={zIndexClassName}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
