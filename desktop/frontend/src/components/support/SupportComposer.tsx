import { useRef, useState, type ReactNode } from "react";
import { EMPTY_COMPOSER, type ComposerValue } from "../../composerValue";
import { terminalFontSizeOf } from "../../hooks/useTerminalFontSize";
import { useSettingsStore } from "../../store/settings";
import type { SupportAttachment } from "../../support/supportChatStore";
import { useSupportAttachments } from "../../support/useSupportAttachments";
import { useSupportDrop } from "../../support/useSupportDrop";
import { ComposerSendButton } from "../ComposerSendButton";
import { InputComposer } from "../InputComposer";
import { composerFontSize } from "../terminal-utils";
import { SupportAttachChips } from "./SupportAttachChips";
import { SupportAttachMenu } from "./SupportAttachMenu";
import { SupportAttachReview } from "./SupportAttachReview";
import { SupportDropOverlay } from "./SupportDropOverlay";
import { SupportFooter } from "./SupportFooter";

// The Agents tab's composer under the support chat, with a paperclip for what
// a report often needs beside the words, and the lessons and news footer
// beneath it. `onSend` answers whether the message went, and only then are the
// field and its attachments cleared.
export function SupportComposer({
  placeholder,
  defaultText,
  aside,
  locked,
  onDraft,
  onScreenshot,
  onRecord,
  onSend,
}: {
  placeholder: string;
  /** What the field starts with, such as a report kept through an update. */
  defaultText?: string;
  aside?: ReactNode;
  /** Nothing can be sent, such as while the agent is being started. */
  locked?: boolean;
  /** What's typed so far, for taking it elsewhere such as an issue. */
  onDraft?: (text: string) => void;
  /** Takes a screenshot of lpm: its path, or empty if the user cancelled. */
  onScreenshot?: () => Promise<string>;
  /** Records lpm; unset where lpm can't. */
  onRecord?: () => Promise<SupportAttachment | null>;
  onSend: (value: ComposerValue, attachments: SupportAttachment[]) => Promise<boolean>;
}) {
  const attach = useSupportAttachments(onScreenshot, onRecord);
  const root = useRef<HTMLDivElement>(null);
  const dragging = useSupportDrop(!locked, root, attach.drop);
  const [value, setValue] = useState<ComposerValue>(EMPTY_COMPOSER);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const fontSize = useSettingsStore((s) => composerFontSize(terminalFontSizeOf(s.terminalFontSize)));
  const ready = !!value.text.trim() && !value.pending && !busy && !locked;

  const send = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      if (await onSend(value, attach.attachments)) {
        attach.clear();
        setValue(EMPTY_COMPOSER);
        setRound((n) => n + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={root} className="shrink-0 px-8 pb-3">
      <div className="mx-auto w-full max-w-[696px]">
        <div className="composer-terminal-surface w-full">
          <InputComposer
            key={round}
            tone="terminal-input"
            autoFocus
            defaultValue={defaultText ? { ...EMPTY_COMPOSER, text: defaultText } : undefined}
            onChange={(next) => {
              setValue(next);
              onDraft?.(next.text);
            }}
            onSubmit={() => void send()}
            fontSize={fontSize}
            placeholder={placeholder}
            aside={aside}
            header={<SupportAttachChips attachments={attach.attachments} onRemove={attach.remove} />}
            extraTools={
              <SupportAttachMenu
                recording={!!onRecord}
                disabled={locked}
                onPick={(kind) => void attach.pick(kind)}
              />
            }
            footer={<ComposerSendButton disabled={!ready} onClick={() => void send()} />}
          />
        </div>
        <SupportFooter />
      </div>
      {dragging && <SupportDropOverlay />}
      {attach.review && (
        <SupportAttachReview
          key={`${attach.review.kind}:${attach.review.file ?? ""}`}
          {...attach.review}
          onAttach={attach.add}
          onClose={attach.closeReview}
        />
      )}
    </div>
  );
}
