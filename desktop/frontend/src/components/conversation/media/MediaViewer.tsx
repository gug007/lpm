import { useState } from "react";
import { ChevronLeft, ChevronRight, Ellipsis, X } from "lucide-react";
import { useViewerArrows } from "../../../hooks/useViewerArrows";
import { revealLabel } from "../../../machineWords";
import { basename } from "../../../path";
import { isPeerMarked, stripMarker } from "../../../peer/markers";
import type { SrcOf } from "../../fileMedia";
import { copyAbsolutePath, revealInFinder } from "../../files/fileActions";
import { Modal } from "../../ui/Modal";
import { ConversationMenu, type ConversationMenuItem } from "../ConversationMenu";
import { copyImage } from "./copyImage";
import { MediaViewerStage } from "./MediaViewerStage";
import type { ViewedMedia } from "./useMediaViewer";

// Dark whatever the theme, like a photo app's.
const ICON =
  "flex h-9 w-9 items-center justify-center rounded-full text-[#bdbdbd] transition-colors hover:bg-white/10 hover:text-white disabled:invisible";

// A reply's pictures and videos, or a prompt's pictures, one at a time over the
// whole window, stepped through with the arrows.
export function MediaViewer({
  items,
  index,
  startAt,
  src,
  onTime,
  onStep,
  onClose,
}: {
  items: ViewedMedia[];
  index: number;
  startAt?: number;
  src: SrcOf;
  /** Where the open video has got to. */
  onTime: (seconds: number) => void;
  onStep: (index: number) => void;
  onClose: () => void;
}) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const item = items[index];
  const step = (by: -1 | 1) => {
    if (items[index + by]) onStep(index + by);
  };
  useViewerArrows(step);
  if (!item) return null;

  const shown = src(item.path, item.version);
  const actions: ConversationMenuItem[] = [
    ...(item.kind === "image" && shown ? [{ label: "Copy image", onClick: () => void copyImage(shown).catch(() => {}) }] : []),
    ...(item.name ? [] : [{ label: "Copy path", onClick: () => void copyAbsolutePath(item.path) }]),
    ...(item.name || isPeerMarked(item.path) ? [] : [{ label: revealLabel(), onClick: () => void revealInFinder(item.path) }]),
  ];

  return (
    <Modal
      open
      onClose={onClose}
      zIndexClassName="z-[60]"
      backdropClassName="bg-black/90"
      contentClassName="flex h-full w-full overflow-hidden"
    >
      <div className="flex min-w-0 flex-1 flex-col bg-[#0e0e0e] text-[#f1f1f1]">
        <div className="grid h-[60px] shrink-0 grid-cols-[1fr_auto_1fr] items-center pr-4">
          <span className="col-start-2 text-[13px] tabular-nums text-[#a3a3a3]">
            {items.length > 1 && `${index + 1} / ${items.length}`}
          </span>
          <div className="flex justify-end gap-1">
            <button
              type="button"
              aria-label="More"
              aria-haspopup="menu"
              aria-expanded={menu !== null}
              onClick={(e) => setMenu(menu ? null : e.currentTarget)}
              className={ICON}
            >
              <Ellipsis size={16} />
            </button>
            <button type="button" aria-label="Close" title="Close (Esc)" onClick={onClose} className={ICON}>
              <X size={17} />
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-between gap-4 px-4">
          <button type="button" aria-label="Previous" title="Previous (←)" disabled={index === 0} onClick={() => step(-1)} className={ICON}>
            <ChevronLeft size={20} />
          </button>
          <div className="flex h-full min-w-0 flex-1 items-center justify-center">
            <MediaViewerStage key={item.path} media={item} src={shown} startAt={startAt} onTime={onTime} />
          </div>
          <button
            type="button"
            aria-label="Next"
            title="Next (→)"
            disabled={index === items.length - 1}
            onClick={() => step(1)}
            className={ICON}
          >
            <ChevronRight size={20} />
          </button>
        </div>
        <div className="flex h-16 shrink-0 items-center justify-center px-6">
          <span className="truncate text-[12.5px] text-[#a3a3a3]" title={item.name ? undefined : stripMarker(item.path)}>
            {item.name ?? basename(item.path)}
          </span>
        </div>
      </div>
      {menu && <ConversationMenu at={{ anchor: menu }} bounds={null} items={actions} onClose={() => setMenu(null)} />}
    </Modal>
  );
}
