import { useRef, type MouseEvent } from "react";
import { PlusIcon, RefreshIcon, StopIcon } from "../icons";
import { EVERY_SERVICE } from "../../projectStartProfile";
import { profileMenuState, serviceMenuState } from "../../serviceMenuState";
import { useRoomBelow } from "../../hooks/useRoomBelow";
import type { ProfileInfo, ServiceInfo } from "../../types";
import { StartMenuItem } from "./StartMenuItem";
import { StartMenuProfileRow } from "./StartMenuProfileRow";
import { StartMenuServiceRow } from "./StartMenuServiceRow";

// What `mt-2` puts between the Start button and the menu.
const GAP = 8;

interface StartMenuProps {
  profiles: ProfileInfo[];
  services: ServiceInfo[];
  activeProfile: string;
  /** The profile the next Start runs. */
  lastProfile?: string;
  /** No `default` of its own names what starts, so every service is a choice too. */
  offersEveryService: boolean;
  running: boolean;
  // Every service it started has ended: the header's button is Restart, so
  // Stop, which puts their tabs away, is here instead.
  allEnded: boolean;
  // What was started, by name, with how each one is doing.
  started: ReadonlyMap<string, ServiceInfo>;
  onRestart: () => void;
  onStop: () => void;
  onClose: () => void;
  onPickProfile: (name: string) => void;
  onToggleService: (name: string) => void;
  onShowService: (name: string) => void;
  onAddService: () => void;
  onAddProfile: () => void;
  onEditService: (service: ServiceInfo) => void;
  onEditProfile: (profile: ProfileInfo) => void;
  onContextMenuService?: (e: MouseEvent, service: ServiceInfo) => void;
  onContextMenuProfile?: (e: MouseEvent, profile: ProfileInfo) => void;
}

export function StartMenu({
  profiles,
  services,
  activeProfile,
  lastProfile,
  offersEveryService,
  running,
  allEnded,
  started,
  onRestart,
  onStop,
  onClose,
  onPickProfile,
  onToggleService,
  onShowService,
  onAddService,
  onAddProfile,
  onEditService,
  onEditProfile,
  onContextMenuService,
  onContextMenuProfile,
}: StartMenuProps) {
  // Profiles section is always shown when at least one service exists, so the
  // user has somewhere to land "+ Add profile". With no services, profiles
  // would have nothing to bundle, so the section stays hidden.
  const showProfilesSection = services.length > 0;
  const everyService = services.map((s) => s.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const room = useRoomBelow(menuRef, GAP);
  return (
    <div
      ref={menuRef}
      data-row-menu="off"
      style={{ maxHeight: room }}
      className="switcher-in absolute right-0 top-full z-50 mt-2 flex min-w-[280px] max-w-[340px] origin-top-right flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {running && (
          <>
            <div className="py-1.5">
              {allEnded ? (
                <StartMenuItem icon={<StopIcon />} label="Stop" hint="closes their tabs" onClick={onStop} />
              ) : (
                <StartMenuItem icon={<RefreshIcon />} label="Restart" hint="every started service" onClick={onRestart} />
              )}
            </div>
            <div className="mx-4 border-t border-[var(--border)]" />
          </>
        )}
        {showProfilesSection && (
          <Section label="Profiles">
            {offersEveryService && (
              <StartMenuProfileRow
                name="All services"
                services={everyService}
                state={running && activeProfile === EVERY_SERVICE ? profileMenuState(everyService, started) : null}
                lastUsed={!running && lastProfile === EVERY_SERVICE}
                onPick={() => onPickProfile(EVERY_SERVICE)}
                onStop={onStop}
                onClose={onClose}
              />
            )}
            {profiles.map((p) => (
              <StartMenuProfileRow
                key={p.name}
                name={p.name}
                services={p.services}
                state={running && activeProfile === p.name ? profileMenuState(p.services, started) : null}
                lastUsed={!running && lastProfile === p.name}
                onPick={() => onPickProfile(p.name)}
                onStop={onStop}
                onClose={onClose}
                onEdit={() => onEditProfile(p)}
                onContextMenu={onContextMenuProfile && ((e) => onContextMenuProfile(e, p))}
              />
            ))}
            <StartMenuItem icon={<PlusIcon />} label="Add profile" muted onClick={onAddProfile} />
          </Section>
        )}
        {showProfilesSection && <div className="mx-4 border-t border-[var(--border)]" />}
        <Section label="Services">
          {services.map((s) => (
            <StartMenuServiceRow
              key={s.name}
              service={s}
              state={serviceMenuState(started.get(s.name))}
              onToggle={() => onToggleService(s.name)}
              onShow={() => onShowService(s.name)}
              onEdit={() => onEditService(s)}
              onContextMenu={onContextMenuService}
            />
          ))}
          <StartMenuItem icon={<PlusIcon />} label="Add service" muted onClick={onAddService} />
        </Section>
      </div>
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="pt-2 pb-1.5">
      <div className="px-4 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
        {label}
      </div>
      {children}
    </div>
  );
}
