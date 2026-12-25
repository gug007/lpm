import { useRef, type MouseEvent } from "react";
import { PlusIcon, RefreshIcon } from "../icons";
import { EVERY_SERVICE } from "../../projectStartProfile";
import { useRoomBelow } from "../../hooks/useRoomBelow";
import type { ProfileInfo, ServiceInfo } from "../../types";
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
  runningServiceNames: Set<string> | null;
  // Started services whose command has ended, by name, with the code each
  // ended with. Clicking one runs it again.
  exited: ReadonlyMap<string, ServiceInfo>;
  onRestart: () => void;
  onStop: () => void;
  onClose: () => void;
  onPickProfile: (name: string) => void;
  onToggleService: (name: string) => void;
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
  runningServiceNames,
  exited,
  onRestart,
  onStop,
  onClose,
  onPickProfile,
  onToggleService,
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
              <button
                type="button"
                onClick={onRestart}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                  <RefreshIcon />
                </span>
                <span className="flex-1 truncate">Restart</span>
                <span className="text-[11px] text-[var(--text-muted)]">every started service</span>
              </button>
            </div>
            <div className="mx-4 border-t border-[var(--border)]" />
          </>
        )}
        {showProfilesSection && (
          <Section label="Profiles">
            {offersEveryService && (
              <StartMenuProfileRow
                name="All services"
                services={services.map((s) => s.name)}
                running={running && activeProfile === EVERY_SERVICE}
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
                running={running && activeProfile === p.name}
                lastUsed={!running && lastProfile === p.name}
                onPick={() => onPickProfile(p.name)}
                onStop={onStop}
                onClose={onClose}
                onEdit={() => onEditProfile(p)}
                onContextMenu={onContextMenuProfile && ((e) => onContextMenuProfile(e, p))}
              />
            ))}
            <AddMenuItem label="Add profile" onClick={onAddProfile} />
          </Section>
        )}
        {showProfilesSection && <div className="mx-4 border-t border-[var(--border)]" />}
        <Section label="Services">
          {services.map((s) => (
            <StartMenuServiceRow
              key={s.name}
              service={s}
              running={runningServiceNames?.has(s.name)}
              ended={exited.get(s.name)}
              onClick={() => onToggleService(s.name)}
              onEdit={() => onEditService(s)}
              onContextMenu={onContextMenuService}
            />
          ))}
          <AddMenuItem label="Add service" onClick={onAddService} />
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

function AddMenuItem({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        <PlusIcon />
      </span>
      <span className="flex-1 truncate">{label}</span>
    </button>
  );
}
