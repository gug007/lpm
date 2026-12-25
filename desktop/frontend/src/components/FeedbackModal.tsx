import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, CircleDot, MessagesSquare, Pencil } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { GetPlatform, GetVersion } from "../../bridge/commands";
import { useAppStore } from "../store/app";
import { clearSupportDraft, editSupportDraft, useSupportDraft } from "../support/supportDraft";
import { FeedbackBotMessage } from "./FeedbackBotMessage";
import { FeedbackChatHeader } from "./FeedbackChatHeader";
import { FeedbackComposer } from "./FeedbackComposer";
import { FeedbackLessonCards } from "./FeedbackLessonCards";
import { FeedbackReply } from "./FeedbackReply";
import { FeedbackTellFriend } from "./FeedbackTellFriend";
import { Modal } from "./ui/Modal";
import { BTN_SECONDARY } from "./ui/buttons";
import {
  feedbackMeta,
  feedbackTitle,
  guessFeedbackKind,
  signedFeedback,
  type FeedbackKind,
} from "./feedbackDraft";
import { FEEDBACK_KINDS } from "./feedbackKinds";

// A chat with the lpm team: the message is written first, then lpm says what it
// reads as and shows the GitHub post it opens, still open to edits.
export function FeedbackModal() {
  const open = useAppStore((state) => state.feedbackOpen);
  const setFeedbackOpen = useAppStore((state) => state.setFeedbackOpen);
  const [text, setText] = useState("");
  // The user's own pick; until there is one, the kind follows the text.
  const [picked, setPicked] = useState<FeedbackKind | null>(null);
  const [sentForReview, setSentForReview] = useState(false);
  const [opened, setOpened] = useState(false);
  const [version, setVersion] = useState("");
  const [platform, setPlatform] = useState("");
  const thread = useRef<HTMLDivElement>(null);
  // Opened with the support window's unsent words, which then follow the edits
  // made here, so going back there doesn't bring older words back.
  const fromDraft = useRef(false);

  const onClose = () => setFeedbackOpen(false);

  const edit = (next: string) => {
    setText(next);
    if (fromDraft.current) editSupportDraft({ ...useSupportDraft.getState().value, text: next });
  };

  const startOver = () => {
    setText("");
    setPicked(null);
    setSentForReview(false);
    setOpened(false);
  };

  useEffect(() => {
    if (!open) {
      startOver();
      return;
    }
    const seed = useAppStore.getState().feedbackSeed;
    fromDraft.current = seed === useSupportDraft.getState().value.text;
    if (seed) {
      setText(seed);
      useAppStore.setState({ feedbackSeed: "" });
    }
    GetVersion()
      .then(setVersion)
      .catch(() => setVersion(""));
    GetPlatform()
      .then(setPlatform)
      .catch(() => setPlatform(""));
  }, [open]);

  const kind = picked ?? guessFeedbackKind(text);
  const option = FEEDBACK_KINDS.find((candidate) => candidate.value === kind);
  const title = feedbackTitle(text);
  const review = sentForReview ? option : undefined;
  const meta = feedbackMeta(version, platform || navigator.platform);

  useLayoutEffect(() => {
    const el = thread.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [review, opened, open]);

  useEffect(() => {
    if (sentForReview)
      thread.current
        ?.querySelector<HTMLButtonElement>("button[type='submit']")
        ?.focus();
  }, [sentForReview]);

  const send = () => {
    if (text.trim()) setSentForReview(true);
  };

  const pick = (next: FeedbackKind) => {
    setPicked(next);
    setOpened(false);
  };

  const handleSubmit = () => {
    if (!review || !title) return;
    BrowserOpenURL(review.url(title, signedFeedback(text, meta)));
    if (fromDraft.current) clearSupportDraft();
    setOpened(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (review) handleSubmit();
      else send();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropClassName="bg-black/50 backdrop-blur-sm"
      contentClassName="w-[min(860px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
        onKeyDown={handleKeyDown}
        className="flex h-[min(720px,calc(100vh-48px))] flex-col"
      >
        <FeedbackChatHeader
          onStartOver={
            text || sentForReview
              ? () => {
                  edit("");
                  startOver();
                }
              : undefined
          }
          onClose={onClose}
        />

        <div
          ref={thread}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          <div className="mx-auto mt-auto flex w-full max-w-[720px] flex-col gap-3 px-6 py-4">
            <FeedbackBotMessage wide>
              Hi! What's on your mind? Bugs, ideas and questions all go to
              GitHub, ready to post. A short lesson might already answer it:
              <FeedbackLessonCards />
            </FeedbackBotMessage>
            {review && (
              <>
                <div className="max-w-[460px] self-end whitespace-pre-wrap break-words rounded-[14px_4px_14px_14px] bg-[var(--text-primary)] px-3.5 py-2.5 text-[13px] leading-[1.55] text-[var(--bg-primary)]">
                  {text.trim()}
                </div>
                <FeedbackReply
                  option={review}
                  guessed={picked === null}
                  title={title}
                  meta={meta}
                  onPick={pick}
                />
                <FeedbackBotMessage wide>
                  <FeedbackTellFriend />
                </FeedbackBotMessage>
                {opened && (
                  <FeedbackBotMessage>
                    <span className="flex items-center gap-1.5">
                      <Check
                        size={13}
                        strokeWidth={2.6}
                        className="shrink-0 text-[var(--accent-green)]"
                      />
                      It's open on GitHub in your browser. Thank you!
                    </span>
                  </FeedbackBotMessage>
                )}
              </>
            )}
          </div>
        </div>

        {review ? (
          <div className="flex min-h-[56px] shrink-0 items-center border-t border-[var(--border)] px-5 py-3">
            <div className="mx-auto flex w-full max-w-[672px] items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  setSentForReview(false);
                  setOpened(false);
                }}
                className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
              >
                <Pencil size={12} strokeWidth={2} />
                Edit message
              </button>
              <p className="flex items-center gap-1.5 text-[12px] leading-snug text-[var(--text-muted)]">
                {review.target === "issue" ? (
                  <CircleDot size={13} strokeWidth={2} className="shrink-0" />
                ) : (
                  <MessagesSquare
                    size={13}
                    strokeWidth={2}
                    className="shrink-0"
                  />
                )}
                {review.hint}
              </p>
            </div>
          </div>
        ) : (
          <FeedbackComposer text={text} onText={edit} onSend={send} />
        )}
      </form>
    </Modal>
  );
}
