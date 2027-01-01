import { useMemo, type MouseEvent, type RefObject } from "react";
import { startWaits } from "../../copySetup";
import { headerRun, type HeaderRunKind } from "../../headerRun";
import { offersEveryService } from "../../projectStartProfile";
import { usePalette } from "../../store/palette";
import type { ProfileInfo, ProjectInfo, ServiceInfo } from "../../types";
import { ChevronDownIcon } from "../icons";
import { NO_DRAG_STYLE } from "./constants";
import { StartMenu } from "./StartMenu";
import { StartStopButton } from "./StartStopButton";

export interface StartStopGroupProps {
  project: ProjectInfo;
  loading: boolean;
  showProfileMenu: boolean;
  profileMenuRef: RefObject<HTMLDivElement | null>;
  onToggleProfileMenu: () => void;
  // Start, Stop or Restart, whichever the button reads.
  onRun: () => void;
  onStop: () => void;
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

// Stop is the only one that takes something down, so it alone is red.
const TONE = {
  calm: {
    group: "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-primary)]",
    hover: "hover:bg-[var(--bg-primary)]/15",
    divider: "border-[var(--bg-primary)]/20",
    open: "bg-[var(--bg-primary)]/15",
  },
  stop: {
    group: "border-[var(--accent-red)] bg-[var(--accent-red)] text-white",
    hover: "hover:bg-black/10",
    divider: "border-white/20",
    open: "bg-black/10",
  },
};
const toneOf = (kind: HeaderRunKind) => (kind === "stop" ? TONE.stop : TONE.calm);

export function StartStopGroup({
  project,
  loading,
  showProfileMenu,
  profileMenuRef,
  onToggleProfileMenu,
  onRun,
  onStop,
  onRestart,
  onPickProfile,
  onToggleService,
  onAddService,
  onAddProfile,
  onEditService,
  onEditProfile,
  onContextMenuService,
  onContextMenuProfile,
}: StartStopGroupProps) {
  // The chevron is always available so users can manage services and
  // profiles even when the project has zero or one service. Only the
  // primary Start/Stop button is hidden when there are no services to run.
  const hasServices = project.allServices.length > 0;
  const run = headerRun(project);
  const started = useMemo(
    () => new Map(project.running ? project.services.map((s) => [s.name, s] as const) : []),
    [project.running, project.services],
  );
  const tone = toneOf(run.kind);
  const waits = startWaits(project) !== null;
  return (
    <div ref={profileMenuRef} className="relative flex" style={NO_DRAG_STYLE}>
      {hasServices ? (
        <div className={`inline-flex h-8 items-stretch rounded-lg border ${tone.group} ${waits ? "opacity-40 [&_button]:!opacity-100" : ""}`}>
          <StartStopButton
            project={project}
            run={run}
            disabled={loading || waits}
            menuOpen={showProfileMenu}
            hoverClassName={tone.hover}
            onClick={onRun}
          />
          <button
            onClick={onToggleProfileMenu}
            disabled={loading || waits}
            aria-label="Services and profiles"
            className={`flex items-center rounded-r-lg border-l px-1.5 transition-all duration-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${tone.divider} ${tone.hover} ${showProfileMenu ? tone.open : ""}`}
          >
            <ChevronDownIcon />
          </button>
        </div>
      ) : (
        <button
          onClick={onToggleProfileMenu}
          disabled={loading || waits}
          aria-label="Services and profiles"
          className={`flex h-8 items-center rounded-lg border border-[var(--border)] px-1.5 transition-all duration-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[var(--terminal-header-active)] hover:text-[var(--text-primary)] ${
            showProfileMenu
              ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
              : "bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
          }`}
        >
          <ChevronDownIcon />
        </button>
      )}
      {showProfileMenu && (
        <StartMenu
          profiles={project.profiles}
          services={project.allServices}
          activeProfile={project.activeProfile}
          lastProfile={project.lastProfile}
          offersEveryService={offersEveryService(project)}
          running={project.running}
          allEnded={run.kind === "restart"}
          started={started}
          onRestart={onRestart}
          onStop={() => {
            onToggleProfileMenu();
            onStop();
          }}
          onClose={onToggleProfileMenu}
          onPickProfile={onPickProfile}
          onToggleService={onToggleService}
          onShowService={(name) => {
            onToggleProfileMenu();
            usePalette.getState().ask({ kind: "service", project: project.name, service: name });
          }}
          onAddService={onAddService}
          onAddProfile={onAddProfile}
          onEditService={onEditService}
          onEditProfile={onEditProfile}
          onContextMenuService={onContextMenuService}
          onContextMenuProfile={onContextMenuProfile}
        />
      )}
    </div>
  );
}
