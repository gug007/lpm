import { GlobeX, RefreshCw } from "lucide-react";
import { failureText, type PageFailure } from "./pageFailure";
import { PagePanel } from "./PagePanel";
import { PagePanelButton } from "./PagePanelButton";
import type { PageTones } from "./pageTones";

interface FailedPageProps {
  failure: PageFailure;
  /** The site as the address has it, such as "staging.example.com". */
  site: string;
  tones: PageTones;
  onRetry: () => void;
}

/** The page area once a load ended without a page. */
export function FailedPage({ failure, site, tones, onRetry }: FailedPageProps) {
  return (
    <PagePanel
      icon={<GlobeX size={28} strokeWidth={1.5} />}
      title={`Couldn't open ${site}`}
      text={failureText(failure)}
      tones={tones}
      actions={
        <PagePanelButton tones={tones} onClick={onRetry}>
          <RefreshCw size={12} />
          Try again
        </PagePanelButton>
      }
    />
  );
}
