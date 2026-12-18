import { Check, Link2 } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { LESSONS, MAKER_NETWORKS, lessonDate } from "../../lessons";
import { TUTORIAL_PLAYLIST_URL } from "../../sidebarNav";
import { TELL_FRIEND_URL } from "../../tellFriend";
import { YoutubeIcon } from "../icons";
import { openLesson } from "../lessons/lessonLinks";
import { NetworkLogo } from "../recap/NetworkLogo";

const NEWEST = LESSONS[0];

const LINK =
  "flex shrink-0 items-center gap-1 rounded-md text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]";

const DIVIDER = <span aria-hidden="true" className="h-3 w-px shrink-0 bg-[var(--border)]" />;

export function SupportFooter() {
  const [copied, flashCopied] = useConfirmFlash();
  const copy = () => void copyToClipboard(TELL_FRIEND_URL).then((ok) => ok && flashCopied());

  return (
    <footer
      aria-label="Lessons and lpm news"
      className="mt-1.5 flex h-6 items-center gap-3 px-0.5 text-[11.5px] text-[var(--text-muted)]"
    >
      {NEWEST ? (
        <button
          type="button"
          onClick={() => openLesson(NEWEST.id)}
          title={`${NEWEST.title} · ${lessonDate(NEWEST.published)}`}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left transition-colors hover:text-[var(--text-primary)]"
        >
          <YoutubeIcon />
          <span className="shrink-0 text-[var(--text-secondary)]">New lesson</span>
          <span className="truncate">{NEWEST.title}</span>
        </button>
      ) : (
        <span className="flex-1" />
      )}
      <button type="button" onClick={() => BrowserOpenURL(TUTORIAL_PLAYLIST_URL)} className={LINK}>
        All lessons
      </button>
      {DIVIDER}
      <span className="flex shrink-0 items-center gap-0.5">
        <span className="mr-1">Follow lpm</span>
        {MAKER_NETWORKS.map(({ network, name, url }) => (
          <button
            key={network}
            type="button"
            aria-label={`lpm's maker on ${name}`}
            title={`News from lpm's maker on ${name}`}
            onClick={() => BrowserOpenURL(url)}
            className="flex h-[22px] w-[22px] items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <NetworkLogo network={network} size={11} />
          </button>
        ))}
      </span>
      {DIVIDER}
      <button type="button" onClick={copy} title={`Copies ${TELL_FRIEND_URL} to share`} className={LINK}>
        {copied ? <Check size={12} /> : <Link2 size={12} />}
        {copied ? "Link copied" : "Tell a friend"}
      </button>
    </footer>
  );
}
