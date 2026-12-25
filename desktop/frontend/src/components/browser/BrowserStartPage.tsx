import type { BrowserService } from "../../browserServices";
import { BrowserServiceList } from "../BrowserServiceList";
import { GlobeIcon } from "../icons";
import type { PageTones } from "./pageTones";

interface BrowserStartPageProps {
  projectLabel: string;
  services: BrowserService[];
  tones: PageTones;
  onOpen: (address: string) => void;
  /** A click anywhere else goes to the address field. */
  onFocusAddress: () => void;
}

/** A Browser tab before it has opened anything. */
export function BrowserStartPage({ projectLabel, services, tones, onOpen, onFocusAddress }: BrowserStartPageProps) {
  return (
    <div
      onClick={onFocusAddress}
      className={`absolute inset-0 flex cursor-text select-none flex-col items-center justify-center gap-4 px-6 text-center ${services.length > 0 ? tones.title : ""}`}
    >
      {services.length > 0 ? (
        <BrowserServiceList projectLabel={projectLabel} services={services} onOpen={onOpen} />
      ) : (
        <>
          <div className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${tones.badge} [&>svg]:h-7 [&>svg]:w-7`}>
            <GlobeIcon />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className={`text-[15px] font-semibold tracking-tight ${tones.title}`}>Search the web</span>
            <span className={`text-xs ${tones.sub}`}>Type a search or enter a web address to get started</span>
          </div>
        </>
      )}
    </div>
  );
}
