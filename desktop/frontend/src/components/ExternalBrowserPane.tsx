import { useEffect, useRef, useState } from "react";
import { toast } from "../notifications/toast";
import { BrowserOpenURL } from "../../bridge/runtime";
import { projectAddress } from "../peer/projectPorts";
import { serverDown, serverName, serviceOf } from "../localServer";
import { recordVisit } from "../visitedPages";
import { toTarget } from "./browserTarget";
import { BrowserServiceList, serviceAddress } from "./BrowserServiceList";
import type { BrowserPaneProps } from "./BrowserPane";
import { AddressField } from "./browser/AddressField";
import { APP_PAGE } from "./browser/pageTones";
import { useServerWait } from "./browser/useServerWait";
import { WaitingForService } from "./browser/WaitingForService";
import { GlobeIcon } from "./icons";

function hostOf(addr: string): string {
  try {
    return new URL(addr).hostname.replace(/^www\./, "") || addr;
  } catch {
    return addr;
  }
}

/** A browser tab whose pages open in the system browser, for platforms where a
 *  page can't be shown inside the pane. */
export function ExternalBrowserPane({ projectName, projectLabel, active, services = [] }: BrowserPaneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [address, setAddress] = useState("");
  const [opened, setOpened] = useState("");
  const turnRef = useRef(0);
  const show = (target: string) => {
    BrowserOpenURL(target);
    recordVisit(projectName, target);
    setOpened(target);
  };
  const { wait, up, hold, drop, start } = useServerWait(projectName, (answered) => show(answered.target));

  useEffect(() => {
    if (active) inputRef.current?.focus();
  }, [active]);

  const open = async (raw: string) => {
    const typed = toTarget(raw);
    if (!typed || typed.startsWith("about:")) return;
    const turn = ++turnRef.current;
    try {
      const target = await projectAddress(projectName, typed);
      const service = serviceOf(projectName, target);
      if (service && (await serverDown(projectName, target))) {
        if (turn === turnRef.current) hold({ target, typed: raw, service: service.name, stale: false });
        return;
      }
      if (turn !== turnRef.current) return;
      drop();
      show(target);
    } catch (err) {
      toast.error(`Couldn't open ${typed}: ${err}`);
    }
  };

  const go = () => {
    void open(address.trim() || !services[0] ? address : serviceAddress(services[0].port));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b border-[var(--border)] bg-[var(--bg-secondary)] px-2 py-1.5">
        <div className="min-w-0 flex-1">
          <AddressField
            projectName={projectName}
            services={services}
            inputRef={inputRef}
            value={address}
            own={opened}
            onType={setAddress}
            onRestore={() => setAddress(opened)}
            onLeave={() => {}}
            onGo={go}
            onOpen={(target) => {
              setAddress(target);
              void open(target);
            }}
          />
        </div>
      </div>
      {wait ? (
        <div className={`relative min-h-0 flex-1 ${APP_PAGE.surface}`}>
          <WaitingForService
            key={wait.target}
            projectName={projectName}
            service={wait.service ?? ""}
            server={serverName(projectName, wait.target)}
            up={up}
            tones={APP_PAGE}
            onStart={() => void start()}
            onCancel={() => {
              turnRef.current++;
              drop();
            }}
          />
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.focus()}
          className="flex min-h-0 flex-1 cursor-text select-none flex-col items-center justify-center gap-4 bg-[var(--bg-primary)] px-6 text-center"
        >
          {!opened && services.length > 0 ? (
            <div className="flex max-h-full min-h-0 w-full justify-center text-[var(--text-primary)]">
              <BrowserServiceList projectLabel={projectLabel} services={services} onOpen={(addr) => void open(addr)} />
            </div>
          ) : (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-muted)] [&>svg]:h-7 [&>svg]:w-7">
                <GlobeIcon />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                  {opened ? `Opened ${hostOf(opened)}` : "Search the web"}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  Pages open in your default browser
                </span>
              </div>
              {opened && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    BrowserOpenURL(opened);
                  }}
                  className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Open again
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
