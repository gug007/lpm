import { useMemo } from "react";
import {
  CARD_DETAIL_GROUPS,
  CARD_PRESET_LABELS,
  cardDetailsFor,
  cardPresetLines,
  cardPresetOf,
  cardView,
  ownCardLayout,
  removeCardLine,
  retitled,
  type BoardCardLayout,
  type CardPresetId,
  type CardTitle,
} from "../../boardCardLayout";
import { cardDetailText, type CardNames } from "../../boardCardDetails";
import type { BoardCard } from "../../boardModel";
import { useBoardCardLayout } from "../../hooks/useBoardCardLayout";
import { useBoardCardPollers } from "../../hooks/useBoardCardPollers";
import { useBoardCardSource } from "../../hooks/useBoardCardSource";
import { useBoardRowStats } from "../../hooks/useBoardRowStats";
import { useSidebarRowLayout } from "../../hooks/useSidebarRowLayout";
import { addLine } from "../../layoutLines";
import { everyDetail } from "../../sidebarRowLayout";
import { saveSettings, useSettingsStore } from "../../store/settings";
import { RowLayoutDialogShell } from "../RowLayoutDialogShell";
import { RowLayoutEditor } from "../RowLayoutEditor";
import { BoardCardLayoutOptions } from "./BoardCardLayoutOptions";
import { CardLayoutStage } from "./CardLayoutStage";

const PRESETS = (Object.keys(CARD_PRESET_LABELS) as CardPresetId[]).map((id) => ({
  value: id,
  label: CARD_PRESET_LABELS[id],
}));
// Drawn when the board has no card to show it with.
const PLACEHOLDER: CardNames = { task: "What the agent works on", project: "Project", agent: "Claude Code" };
const NO_CARDS: BoardCard[] = [];

interface BoardCardLayoutDialogProps {
  // The card it's drawn with: the board's first.
  sample: BoardCard | undefined;
  projectLabel: string;
  onClose: () => void;
}

/** The Board cards builder: the Project rows builder for the cards on the
 *  board, beside them so they change as the layout does. */
export function BoardCardLayoutDialog({ sample, projectLabel, onClose }: BoardCardLayoutDialogProps) {
  const card = useBoardCardLayout();
  const sidebar = useSidebarRowLayout();
  const saved = useSettingsStore((s) => s.boardCardLayout !== undefined);
  const view = useMemo(() => cardView(card, sidebar), [card, sidebar]);
  const all = useMemo(() => cardDetailsFor(card.title), [card.title]);
  // Every detail is looked up for the sample, so the tray can say what each
  // would show.
  const readAll = useMemo(() => everyDetail(view.row), [view.row]);
  const sampleCards = useMemo(() => (sample ? [sample] : NO_CARDS), [sample]);
  useBoardCardPollers(sampleCards, readAll);
  useBoardRowStats(sampleCards, readAll);
  const names = sample?.agent
    ? { task: sample.agent.title, project: projectLabel, agent: sample.agent.provider }
    : sample
      ? { ...PLACEHOLDER, project: projectLabel }
      : PLACEHOLDER;
  const { src, nodes } = useBoardCardSource(sample?.project, names, readAll);
  const own = ownCardLayout(card, sidebar);

  const store = (next: BoardCardLayout) => void saveSettings({ boardCardLayout: next });
  // Changing a line or an option keeps the cards' own layout from then on.
  const save = (patch: Partial<BoardCardLayout>) => store({ ...own, ...patch });
  // The title can change while the cards still follow the sidebar.
  const setTitle = (title: CardTitle) => store({ ...card, title, lines: retitled(card.lines, title) });
  const pickPreset = (id: CardPresetId) =>
    id === "sidebar" ? store({ ...card, followSidebar: true }) : save({ lines: cardPresetLines(id, card.title) });

  return (
    <RowLayoutDialogShell
      title="Board cards"
      intro={
        <>
          Drag details onto <span className="font-medium text-[var(--text-secondary)]">{names[card.title]}</span>'s
          card, drawn as the board draws it. Every card follows.
        </>
      }
      left={Infinity}
      onClose={onClose}
      presets={PRESETS}
      preset={cardPresetOf(card)}
      onPreset={pickPreset}
      canReset={saved}
      onReset={() => void saveSettings({ boardCardLayout: undefined })}
      options={<BoardCardLayoutOptions options={own} onTitle={setTitle} onChange={save} />}
      note="Always on a card: the title, the eye button and the agent's state with its time. The preview and the reply box are set in View. A line with nothing to say for a card stays hidden on it. Same as sidebar draws your Project rows until you change a line or an option here."
    >
      <RowLayoutEditor
        lines={view.lines}
        onChange={(lines) => save({ lines })}
        all={all}
        groups={CARD_DETAIL_GROUPS}
        noun="card"
        valueOf={(detail) => (sample ? cardDetailText(detail, src, view.row) : undefined)}
        renderStage={(stage) => (
          <CardLayoutStage
            {...stage}
            lineCount={view.lines.length}
            title={names[card.title]}
            keepEnd={card.title === "project"}
            state={sample?.agent?.state ?? "done"}
            src={src}
            nodes={nodes}
            row={view.row}
            onRemoveLine={(line) => save({ lines: removeCardLine(view.lines, line) })}
            onAddLine={() => save({ lines: addLine(view.lines) })}
          />
        )}
      />
    </RowLayoutDialogShell>
  );
}
