import { useCallback, useEffect, useRef } from "react";
import { ProjectFolderGone } from "../../bridge/commands";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { useEventListener } from "./useEventListener";

// A folder brought back in Finder, or on a drive plugged in again, says nothing.
const LOOK_AGAIN_MS = 3000;

/** Whether the project's folder is missing. Looked at when the page is shown and
 *  on coming back to lpm, and over and over only while it's gone. */
export function useFolderGone(project: ProjectInfo, visible: boolean): boolean {
  const { name, root, isRemote } = project;
  const gone = !!project.folderGone;
  const goneRef = useRef(gone);
  goneRef.current = gone;
  const looks = visible && !isRemote && root !== "";

  const look = useCallback(async () => {
    if (document.visibilityState === "hidden") return;
    // A connected computer on an older lpm doesn't know the question.
    const now = await ProjectFolderGone(name).catch(() => goneRef.current);
    if (!!now !== goneRef.current) await useAppStore.getState().refreshProjects();
  }, [name]);

  useEventListener("focus", () => void look(), window, looks);
  useEffect(() => {
    if (looks) void look();
  }, [looks, root, look]);
  useEffect(() => {
    if (!looks || !gone) return;
    const timer = window.setInterval(() => void look(), LOOK_AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [looks, gone, look]);

  return gone;
}
