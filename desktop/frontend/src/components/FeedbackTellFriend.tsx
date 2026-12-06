import { Check, Link2 } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { copyToClipboard } from "../copyToClipboard";
import { useConfirmFlash } from "../hooks/useConfirmFlash";
import { socialPostUrl, type SocialNetwork } from "../socialPost";
import { TELL_FRIEND_POST, TELL_FRIEND_URL } from "../tellFriend";
import { NetworkLogo } from "./recap/NetworkLogo";
import { BTN_SECONDARY_SM } from "./ui/buttons";

const NETWORKS: { network: SocialNetwork; name: string }[] = [
  { network: "x", name: "X" },
  { network: "linkedin", name: "LinkedIn" },
];

const BUTTON = `${BTN_SECONDARY_SM} inline-flex items-center justify-center gap-1.5`;

export function FeedbackTellFriend() {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = () => void copyToClipboard(TELL_FRIEND_URL).then((ok) => ok && flashCopied());

  return (
    <div
      role="group"
      aria-label="Tell a friend about lpm"
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--border)] px-6 py-3"
    >
      <p className="text-[12px] font-medium text-[var(--text-secondary)]">
        Tell a friend about lpm
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={copy} className={`${BUTTON} min-w-[96px]`}>
          {copied ? <Check size={12} /> : <Link2 size={12} />}
          {copied ? "Copied" : "Copy link"}
        </button>
        {NETWORKS.map(({ network, name }) => (
          <button
            key={network}
            type="button"
            aria-label={`Post about lpm on ${name}`}
            title={`Opens a post on ${name} for you to edit`}
            onClick={() => BrowserOpenURL(socialPostUrl(network, TELL_FRIEND_POST))}
            className={BUTTON}
          >
            <NetworkLogo network={network} size={11} />
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
