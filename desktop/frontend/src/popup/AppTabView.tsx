import { useMemo, useState } from "react";
import { RotateCw } from "lucide-react";
import { PageErrorsButton } from "../components/browser/PageErrorsButton";
import { PageFindBar } from "../components/browser/PageFindBar";
import { usePageHoles } from "../pageHoles/pageHoles";
import { basename } from "../path";
import type { ActionInfo } from "../types";
import { stripMarker } from "../peer/markers";
import { PageFailed } from "./PageFailed";
import { pageProblem } from "./pageProblem";
import { PopupAge } from "./PopupAge";
import { drawsInFrame, PopupFrame } from "./PopupFrame";
import { PopupNote } from "./PopupNote";
import { usePopupTheme } from "./popupTheme";
import { useActionPopup } from "./useActionPopup";
import { useAppFind } from "./useAppFind";
import { usePageRestart } from "./usePageRestart";
import { SHOWN_FORMATS, type PopupPayload } from "./popupTypes";
import { tabContent, useKeptTabContent } from "./tabPages";

interface AppTabViewProps {
  tabId: string;
  project: string;
  actionName: string;
  // The action as the project has it now; null once the config dropped it.
  action: ActionInfo | null;
  label: string;
  active: boolean;
}

// An action's app: its page filling a tab, under a bar with its title, how old
// its data is and a refresh. The page keeps running while another tab is in
// front, and keeps clear of anything the app draws over it.
export function AppTabView({ tabId, project, actionName, action, label, active }: AppTabViewProps) {
  const page = action?.app ?? action?.popup;
  const drawn = !page || (SHOWN_FORMATS.has(page.format) && !page.problem);
  const { content, loading, failure, refresh } = useActionPopup(
    project,
    actionName,
    active && drawn,
    "tab",
    tabContent(tabId),
  );
  useKeptTabContent(tabId, content);
  const theme = usePopupTheme();
  const [frameFailure, setFrameFailure] = useState<string | null>(null);
  const [errorsId, setErrorsId] = useState<string | null>(null);

  const payload = useMemo<PopupPayload | null>(
    () =>
      content
        ? {
            data: content.data ?? null,
            text: content.text ?? "",
            error: content.dataError ?? "",
            theme,
            project: stripMarker(project),
            action: actionName,
            view: "tab",
          }
        : null,
    [content, theme, project, actionName],
  );

  const title = page?.title || action?.label || label;
  const problem = pageProblem(page, content, failure, frameFailure);
  const { round, beforeRefresh } = usePageRestart(tabId, errorsId, loading);
  const { find, onFinder } = useAppFind(tabId, !!content?.html && !problem, content?.updatedAt);
  const overPage = usePageHoles((s) => s.cuts) || drawsInFrame();
  const findBar = find.request > 0 && <PageFindBar find={find} over={overPage} shown={active} />;
  const file = content?.file && stripMarker(content.file);
  const again = () => {
    beforeRefresh();
    setFrameFailure(null);
    refresh();
  };
  const refreshNote = content && !problem ? content.refreshError || failure : null;
  const note = refreshNote
    ? `Couldn't refresh: ${refreshNote}`
    : content?.dataError && !problem
      ? `Data: ${content.dataError}`
      : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-secondary)]">
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-[var(--border)] px-3">
        <span className="min-w-0 shrink truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
          {title}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--accent-amber)]" title={note ?? undefined}>
          {note}
        </span>
        {errorsId && !problem && (
          <PageErrorsButton id={errorsId} projectName={project} app={{ title, action: actionName, file }} />
        )}
        {!!content?.updatedAt && !problem && <PopupAge updatedAt={content.updatedAt} />}
        {drawn && (
          <button
            type="button"
            aria-label="Refresh"
            title="Refresh"
            onClick={again}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--terminal-header-active)] hover:text-[var(--text-primary)]"
          >
            <RotateCw size={12} className={loading ? "animate-spin" : undefined} />
          </button>
        )}
      </div>
      {!overPage && findBar}
      <div className="relative min-h-0 flex-1">
        {overPage && findBar}
        {problem && "failure" in problem ? (
          <PageFailed
            projectName={project}
            name={title}
            failure={problem.failure}
            fixable={problem.fixable}
            retrying={loading}
            onRetry={again}
          />
        ) : problem ? (
          <PopupNote tone="error">{problem.note}</PopupNote>
        ) : content?.html && payload ? (
          <>
            <PopupNote>{title}</PopupNote>
            <div className="absolute inset-0">
              <PopupFrame
                key={`${theme.mode}-${round}`}
                tabId={tabId}
                html={content.html}
                file={content.file}
                payload={payload}
                width="100%"
                height="100%"
                shown={active}
                name={file ? basename(file) : title}
                onErrorsId={setErrorsId}
                onFinder={onFinder}
                onFind={find.open}
                onFailure={setFrameFailure}
                onRefresh={refresh}
              />
            </div>
          </>
        ) : (
          <PopupNote>{active ? "Loading…" : ""}</PopupNote>
        )}
      </div>
    </div>
  );
}
