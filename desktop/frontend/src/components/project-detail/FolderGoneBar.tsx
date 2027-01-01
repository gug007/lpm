import { FolderX } from "lucide-react";
import { useState } from "react";
import { BrowseFolder, LocateImportedProject } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { useAppStore } from "../../store/app";
import type { ProjectInfo } from "../../types";
import { BarButton } from "../BarButton";
import { ProjectBar } from "../ProjectBar";
import { RemoteFolderBrowserModal } from "../RemoteFolderBrowserModal";
import { RemoveProjectDialog } from "../RemoveProjectDialog";

interface FolderGoneBarProps {
  project: ProjectInfo;
  label: string;
  // The connected computer the project is on, whose folders are browsed instead.
  host?: { slug: string; alias: string };
}

// The project's folder was moved or deleted outside lpm, so nothing starts until
// it's back or chosen again.
export function FolderGoneBar({ project, label, host }: FolderGoneBarProps) {
  const [removing, setRemoving] = useState(false);
  const [browsingHost, setBrowsingHost] = useState(false);
  const [busy, setBusy] = useState(false);
  const title = `Choose the folder of ${label}`;
  const path = project.folderGone;

  const use = async (folder: string) => {
    setBusy(true);
    try {
      await LocateImportedProject(project.name, folder);
      await useAppStore.getState().refreshProjects();
    } catch (err) {
      toast.error(`Couldn't set the folder of ${label}: ${err}`);
    } finally {
      setBusy(false);
    }
  };
  const choose = async () => {
    if (host) return setBrowsingHost(true);
    const folder = await BrowseFolder("", title);
    if (folder) await use(folder);
  };

  return (
    <>
      <ProjectBar role="status">
        <FolderX size={14} className="shrink-0 text-[var(--accent-amber)]" />
        <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]" title={path}>
          lpm can't find <span className="font-mono">{path}</span>. It may have been moved or deleted.
        </span>
        <BarButton onClick={() => setRemoving(true)}>Remove from lpm</BarButton>
        <BarButton strong disabled={busy} onClick={() => void choose()}>
          Choose folder…
        </BarButton>
      </ProjectBar>
      {removing && <RemoveProjectDialog project={project} onClose={() => setRemoving(false)} />}
      {host && (
        <RemoteFolderBrowserModal
          open={browsingHost}
          slug={host.slug}
          alias={host.alias}
          title={title}
          confirmLabel="Use this folder"
          onChoose={(folder) => {
            setBrowsingHost(false);
            void use(folder);
          }}
          onClose={() => setBrowsingHost(false)}
        />
      )}
    </>
  );
}
