import { Check, Link2 } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { copyToClipboard } from "../copyToClipboard";
import { useConfirmFlash } from "../hooks/useConfirmFlash";
import { MAKER_LINKEDIN_URL, MAKER_X_URL } from "../lessons";
import { socialPostUrl, type SocialNetwork } from "../socialPost";
import { TELL_FRIEND_POST, TELL_FRIEND_URL } from "../tellFriend";
import { NetworkLogo } from "./recap/NetworkLogo";
import { BTN_SECONDARY_SM, TEXT_ACTION } from "./ui/buttons";

const NETWORKS: { network: SocialNetwork; name: string; news: string }[] = [
  { network: "x", name: "X", news: MAKER_X_URL },
  { network: "linkedin", name: "LinkedIn", news: MAKER_LINKEDIN_URL },
];

const BUTTON = `${BTN_SECONDARY_SM} inline-flex items-center justify-center gap-1.5`;

export function FeedbackTellFriend() {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = () => void copyToClipboard(TELL_FRIEND_URL).then((ok) => ok && flashCopied());

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span>Enjoying lpm? Tell a friend:</span>
        <div role="group" aria-label="Tell a friend about lpm" className="flex items-center gap-2">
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
      <div className="mt-1.5 flex flex-wrap items-center gap-x-1 text-[12px] text-[var(--text-muted)]">
        <span className="mr-0.5">Follow lpm news on</span>
        {NETWORKS.map(({ network, name, news }) => (
          <button
            key={network}
            type="button"
            aria-label={`lpm's maker on ${name}`}
            title={`News from lpm's maker on ${name}`}
            onClick={() => BrowserOpenURL(news)}
            className={TEXT_ACTION}
          >
            <NetworkLogo network={network} size={11} />
            {name}
          </button>
        ))}
      </div>
    </>
  );
}
