import { useRowDataOf } from "../hooks/useRowDataOf";
import { useRowFetchLayout, useSidebarRowLayout } from "../hooks/useSidebarRowLayout";
import { ROW_DETAIL_GROUPS, detailText } from "../sidebarRowDetails";
import {
  DEFAULT_ROW_LAYOUT,
  ROW_DETAILS,
  ROW_PRESET_LABELS,
  presetLines,
  presetOf,
  removeLine,
  type RowPresetId,
  type SidebarRowLayout,
} from "../sidebarRowLayout";
import { addLine } from "../layoutLines";
import { useAppStore } from "../store/app";
import { closeRowLayoutDialog } from "../store/rowLayoutDialog";
import { saveSettings, useSettingsStore } from "../store/settings";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { DIALOG_GAP, RowLayoutDialogShell } from "./RowLayoutDialogShell";
import { RowLayoutEditor } from "./RowLayoutEditor";
import { RowLayoutOptions } from "./RowLayoutOptions";
import { RowLayoutStage } from "./RowLayoutStage";
import { rowSampleBuiltIns, type RowSample } from "./rowSample";
import { ROW_LAYOUT_VIDEO_LENGTH, ROW_LAYOUT_VIDEO_URL } from "../rowLayoutVideo";
import { VideoLink } from "./ui/VideoLink";

// A sidebar row is the sidebar less the list's left padding and the 8px the
// scrollbar keeps on the right.
const ROW_INSET = 16;
const PRESETS = (Object.keys(ROW_PRESET_LABELS) as RowPresetId[]).map((id) => ({
  value: id,
  label: ROW_PRESET_LABELS[id],
}));

/** The Row builder's window, beside the sidebar. */
export function RowLayoutDialogBody() {
  const layout = useSidebarRowLayout();
  const sidebarWidth = useSettingsStore((s) => s.sidebarWidth) || 260;
  const selected = useAppStore((s) => s.selected);
  const projects = useAppStore((s) => s.projects);
  const rowDataOf = useRowDataOf(useRowFetchLayout());
  const project = projects.find((p) => p.name === selected) ?? projects.find((p) => !p.isRemote) ?? projects[0];
  const sample: RowSample = {
    project,
    name: project ? displayNameForProjectName(project.name, projects) : "project",
    data: project ? rowDataOf(project) : {},
    builtIns: rowSampleBuiltIns(project),
  };

  const save = (patch: Partial<SidebarRowLayout>) => void saveSettings({ sidebarRowLayout: { ...layout, ...patch } });

  return (
    <RowLayoutDialogShell
      title="Project rows"
      intro={
        <>
          Drag details onto <span className="font-medium text-[var(--text-secondary)]">{sample.name}</span>'s row,
          drawn as the sidebar draws it. Every project follows.
        </>
      }
      aside={<VideoLink url={ROW_LAYOUT_VIDEO_URL} label="Video guide" length={ROW_LAYOUT_VIDEO_LENGTH} />}
      left={sidebarWidth + DIALOG_GAP}
      onClose={closeRowLayoutDialog}
      presets={PRESETS}
      preset={presetOf(layout.lines)}
      onPreset={(id) => save({ lines: presetLines(id) })}
      canReset={JSON.stringify(layout) !== JSON.stringify(DEFAULT_ROW_LAYOUT)}
      onReset={() => void saveSettings({ sidebarRowLayout: undefined })}
      options={<RowLayoutOptions options={layout} onChange={save} />}
      note="Always on the row: the running dot, the name, and the agent arrow and ⋮ at the end of line 1. A line with nothing to say for a project stays hidden for it. On a narrow sidebar the right side keeps its details whole and the left side gives way first."
    >
      <RowLayoutEditor
        lines={layout.lines}
        onChange={(lines) => save({ lines })}
        all={ROW_DETAILS}
        groups={ROW_DETAIL_GROUPS}
        noun="row"
        valueOf={(detail) => (project ? detailText(detail, sample.data, sample.builtIns.flags, layout) : undefined)}
        renderStage={(stage) => (
          <RowLayoutStage
            {...stage}
            lineCount={layout.lines.length}
            sample={sample}
            layout={layout}
            rowWidth={sidebarWidth - ROW_INSET}
            onRemoveLine={(line) => save({ lines: removeLine(layout.lines, line) })}
            onAddLine={() => save({ lines: addLine(layout.lines) })}
          />
        )}
      />
    </RowLayoutDialogShell>
  );
}
