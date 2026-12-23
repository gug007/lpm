import type { MouseEvent } from "react";
import { PencilIcon, PlayIcon, PlusIcon, RefreshIcon, StopIcon } from "../icons";
import { serviceCrashed, serviceExitText } from "../../serviceExit";
import { EVERY_SERVICE } from "../../projectStartProfile";
import type { ProfileInfo, ServiceInfo } from "../../types";
import { StateGlyph } from "../StateGlyph";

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
  return (
    <div data-row-menu="off" className="switcher-in absolute right-0 top-full z-50 mt-2 min-w-[280px] max-w-[340px] origin-top-right overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl">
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
            <ProfileMenuItem
              name="All services"
              services={services.map((s) => s.name)}
              running={running && activeProfile === EVERY_SERVICE}
              lastUsed={!running && lastProfile === EVERY_SERVICE}
              onClick={() => onPickProfile(EVERY_SERVICE)}
            />
          )}
          {profiles.map((p) => (
            <ProfileMenuItem
              key={p.name}
              name={p.name}
              services={p.services}
              running={running && activeProfile === p.name}
              lastUsed={!running && lastProfile === p.name}
              onClick={() => onPickProfile(p.name)}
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
          <ServiceMenuItem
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

interface ServiceMenuItemProps {
  service: ServiceInfo;
  running?: boolean;
  // The service as it was started, once its command ended.
  ended?: ServiceInfo;
  onClick: () => void;
  onEdit: () => void;
  onContextMenu?: (e: MouseEvent, service: ServiceInfo) => void;
}

function ServiceMenuItem({ service, running, ended, onClick, onEdit, onContextMenu }: ServiceMenuItemProps) {
  const badge = service.port > 0 ? `:${service.port}` : undefined;
  const restarting = !!ended?.restarting;
  const crashed = !!ended && !restarting && serviceCrashed(ended);
  return (
    <div
      className={`group relative flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)] ${
        running ? "text-[var(--text-primary)] font-medium" : "text-[var(--text-secondary)]"
      }`}
      onContextMenu={onContextMenu ? (e) => onContextMenu(e, service) : undefined}
    >
      <button
        onClick={onClick}
        className="flex flex-1 items-center gap-2.5 text-left"
      >
        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          {running ? (
            <StateGlyph state="running" size="sm" />
          ) : restarting ? (
            <StateGlyph state="starting" size="sm" />
          ) : crashed ? (
            <StateGlyph state="crashed" size="sm" />
          ) : null}
        </span>
        <span className="flex-1 truncate font-mono">{service.name}</span>
        {ended && (
          <span
            className={`shrink-0 text-[11px] ${
              crashed
                ? "text-[var(--accent-red-text)]"
                : restarting
                  ? "text-[var(--accent-amber-text)]"
                  : "text-[var(--text-muted)]"
            }`}
          >
            {restarting ? "starting again" : serviceExitText(ended)}
          </span>
        )}
        {badge && (
          <span className="text-[11px] text-[var(--text-muted)] tabular-nums">{badge}</span>
        )}
      </button>
      <RowActions onEdit={onEdit} onToggle={onClick} running={running} restart={!!ended} />
    </div>
  );
}

interface ProfileMenuItemProps {
  name: string;
  services: string[];
  running?: boolean;
  lastUsed?: boolean;
  onClick: () => void;
  /** Absent for a choice that isn't a profile of the project's own. */
  onEdit?: () => void;
  onContextMenu?: (e: MouseEvent) => void;
}

function ProfileMenuItem({ name, services, running, lastUsed, onClick, onEdit, onContextMenu }: ProfileMenuItemProps) {
  return (
    <div
      className={`group relative flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] ${
        running ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
      }`}
      onContextMenu={onContextMenu}
    >
      <button
        onClick={onClick}
        className="flex flex-1 items-start gap-2.5 text-left"
      >
        <span className="mt-[6px] flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          {running ? <StateGlyph state="running" size="sm" /> : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className={`truncate text-[13px] ${running ? "font-medium" : ""}`}>{name}</span>
            {lastUsed && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Last used</span>}
          </span>
          <span className="truncate text-[11px] text-[var(--text-muted)] font-mono">
            {services.join(" · ")}
          </span>
        </span>
      </button>
      <RowActions onEdit={onEdit} onToggle={onClick} running={running} alignTop />
    </div>
  );
}

// The play/stop icon does what clicking the row does; it reads as a button, so
// it is one.
function RowActions({
  onEdit,
  onToggle,
  running,
  restart = false,
  alignTop = false,
}: {
  onEdit?: () => void;
  onToggle: () => void;
  running?: boolean;
  restart?: boolean;
  alignTop?: boolean;
}) {
  return (
    <span
      className={`flex shrink-0 items-center gap-1 ${alignTop ? "mt-[6px]" : ""}`}
    >
      {onEdit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          aria-label="Edit"
          className="rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100"
        >
          <PencilIcon size={12} />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        aria-label={restart ? "Restart" : running ? "Stop" : "Start"}
        className="rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100"
      >
        {restart ? <RefreshIcon /> : running ? <StopIcon /> : <PlayIcon />}
      </button>
    </span>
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
