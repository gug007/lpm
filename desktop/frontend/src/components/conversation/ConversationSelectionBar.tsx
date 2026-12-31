import { useLayoutEffect, useRef, type RefObject } from "react";
import { Check, Copy, GitFork, ListChecks, Quote, Volume2, X } from "lucide-react";
import { writeClipboard } from "../../copyToClipboard";
import { chordLabel } from "../../keys";
import { useConfirmFlashFor } from "../../hooks/useConfirmFlash";
import { useSettingsStore } from "../../store/settings";
import { useTTSStore } from "../../store/tts";
import { keepWordsAsTodo, todoListName } from "../../todoKeep";
import { READ_CHORD } from "../../tts/readChord";
import { plainParts } from "../../tts/speechParts";
import { Tooltip } from "../ui/Tooltip";
import { FLOATING_SURFACE, useConversationScope } from "./conversationScope";
import { selectionSpot } from "./selectionSpot";
import { useAnswerSelection } from "./useAnswerSelection";

const BUTTON =
  "flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]";

// Over words selected in an answer: quoting just those, asking about them in a
// fork so this chat stays on its task, copying them, keeping them as a to-do of
// the project, and, with Read aloud on, hearing them. It moves with the words as the conversation scrolls.
export function ConversationSelectionBar({
  scroller,
  active,
}: {
  scroller: RefObject<HTMLElement | null>;
  active: boolean;
}) {
  const { quote, askAside, origin, projectName } = useConversationScope();
  const canRead = useSettingsStore((s) => Boolean(s.ttsEnabled));
  const hotkey = useSettingsStore((s) => Boolean(s.experimentalTTS));
  const bar = useRef<HTMLDivElement>(null);
  const selected = useAnswerSelection(scroller, bar, active);
  const saving = useRef(false);
  const [copied, flash] = useConfirmFlashFor<{ ok: boolean; range: Range }>();

  useLayoutEffect(() => {
    const el = bar.current;
    const list = scroller.current;
    if (!selected || !el || !list) return;
    const place = () => {
      const lines = [...selected.range.getClientRects()].filter((line) => line.width > 0);
      const size = { width: el.offsetWidth, height: el.offsetHeight };
      const spot = selectionSpot(lines, list.getBoundingClientRect(), size);
      el.style.visibility = spot ? "visible" : "hidden";
      if (spot) el.style.transform = `translate(${spot.left}px, ${spot.top}px)`;
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(list);
    list.addEventListener("scroll", place, { passive: true });
    return () => {
      resized.disconnect();
      list.removeEventListener("scroll", place);
    };
  }, [selected, scroller]);

  if (!selected) return null;
  const { at, text, range } = selected;
  const letGo = () => document.getSelection()?.removeAllRanges();
  const take = (into: () => void) => () => {
    letGo();
    into();
  };
  const saveTodo = async () => {
    if (saving.current) return;
    saving.current = true;
    if (await keepWordsAsTodo(projectName, text)) letGo();
    saving.current = false;
  };
  const said = copied?.range === range ? copied : null;
  const CopyIcon = !said ? Copy : said.ok ? Check : X;
  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label="Selected words"
      data-find-skip
      // Pressing a button would otherwise let the selection go first.
      onMouseDown={(event) => event.preventDefault()}
      className={`absolute left-0 top-0 z-20 flex items-center gap-0.5 rounded-lg border p-0.5 shadow-lg ${FLOATING_SURFACE}`}
    >
      <button type="button" onClick={take(() => quote(text))} className={BUTTON}>
        <Quote size={13} aria-hidden="true" />
        Quote
      </button>
      {askAside && (
        <Tooltip content="Ask about it in a fork of this chat" side="bottom">
          <button type="button" onClick={take(() => askAside(at, text))} className={BUTTON}>
            <GitFork size={13} aria-hidden="true" />
            Ask aside
          </button>
        </Tooltip>
      )}
      <button
        type="button"
        onClick={() => void writeClipboard(text).then((ok) => flash({ ok, range }))}
        className={BUTTON}
      >
        <CopyIcon size={13} aria-hidden="true" />
        <span role="status">{!said ? "Copy" : said.ok ? "Copied" : "Couldn't copy"}</span>
      </button>
      <Tooltip content={`For later, in ${todoListName(projectName)}`} side="bottom">
        <button type="button" onClick={() => void saveTodo()} className={BUTTON}>
          <ListChecks size={13} aria-hidden="true" />
          To-do
        </button>
      </Tooltip>
      {canRead && (
        <button
          type="button"
          onClick={take(() => void useTTSStore.getState().read(plainParts(text), null, origin?.() ?? null))}
          className={BUTTON}
        >
          <Volume2 size={13} aria-hidden="true" />
          Read
          {hotkey && <span className="text-[11px] font-normal text-[var(--text-muted)]">{chordLabel(READ_CHORD)}</span>}
        </button>
      )}
    </div>
  );
}
