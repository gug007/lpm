import { ExternalLink, GlobeX, RefreshCw } from "lucide-react";
import { OUTSIDE_LABEL } from "./browserToolActs";
import { failureText, plainAddress, type PageFailure } from "./pageFailure";
import { PagePanel } from "./PagePanel";
import { PagePanelButton } from "./PagePanelButton";
import type { PageTones } from "./pageTones";

interface FailedPageProps {
  failure: PageFailure;
  /** The site as the address has it, such as "staging.example.com". */
  site: string;
  tones: PageTones;
  onRetry: () => void;
  /** Opens it in the default browser, which can ask about a certificate. lpm never skips the check. */
  onOutside: () => void;
  onOpen: (url: string) => void;
}

/** The page area once a load ended without a page. */
export function FailedPage({ failure, site, tones, onRetry, onOutside, onOpen }: FailedPageProps) {
  const plain = plainAddress(failure);
  return (
    <PagePanel
      icon={<GlobeX size={28} strokeWidth={1.5} />}
      title={`Couldn't open ${site}`}
      text={failureText(failure)}
      tones={tones}
      actions={
        <>
          {failure.reason === "certificate" && (
            <PagePanelButton tones={tones} onClick={onOutside}>
              <ExternalLink size={12} />
              {OUTSIDE_LABEL}
            </PagePanelButton>
          )}
          {plain && (
            <PagePanelButton tones={tones} onClick={() => onOpen(plain)}>
              Open with http
            </PagePanelButton>
          )}
          <PagePanelButton tones={tones} onClick={onRetry}>
            <RefreshCw size={12} />
            Try again
          </PagePanelButton>
        </>
      }
    />
  );
}
