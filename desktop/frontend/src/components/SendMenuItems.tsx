import { AlarmClock, BookOpen, GitFork, ListChecks, ListEnd } from "lucide-react";
import { enterHint } from "../shortcutHints";
import { DuplicatesMenuItem } from "./DuplicatesMenuItem";
import { ForwardIcon, SquarePenIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import type { SendSplitButtonProps } from "./SendSplitButton";

type SendMenuItemsProps = Pick<
  SendSplitButtonProps,
  "onSaveDraft" | "onSendInPlace" | "saveTodo" | "sendWhenDone" | "onSendLater" | "onSendElsewhere" | "onSendInFork" | "onRunInDuplicates"
> & {
  dupes: number;
  onDupes: (count: number) => void;
  onPicked: () => void;
};

// The other ways to send a prompt: without scrolling the chat, when the agent
// is done or later, as a draft or a to-do, to another tab or a fork, or in several
// duplicates at once.
export function SendMenuItems({
  onSaveDraft,
  onSendInPlace,
  saveTodo,
  sendWhenDone,
  onSendLater,
  onSendElsewhere,
  onSendInFork,
  onRunInDuplicates,
  dupes,
  onDupes,
  onPicked,
}: SendMenuItemsProps) {
  const pick = (run: () => void) => () => {
    onPicked();
    run();
  };
  return (
    <>
      {onSendInPlace && (
        <ContextMenuItem
          label="Send without scrolling"
          description="Stay where you're reading in the chat"
          icon={<BookOpen size={13} strokeWidth={1.5} />}
          shortcut={enterHint({ meta: true, shift: true })}
          onClick={pick(onSendInPlace)}
        />
      )}
      {sendWhenDone && (
        <ContextMenuItem
          label="Send when done"
          description={sendWhenDone.hint}
          icon={<ListEnd size={13} strokeWidth={1.5} />}
          shortcut={enterHint({ alt: true, shift: true })}
          onClick={pick(sendWhenDone.run)}
        />
      )}
      {onSendLater && (
        <ContextMenuItem
          label="Send later"
          description="Pick a moment on a timeline, today or later"
          icon={<AlarmClock size={13} strokeWidth={1.5} />}
          shortcut={enterHint({ alt: true })}
          onClick={pick(onSendLater)}
        />
      )}
      <ContextMenuItem
        label="Save as draft"
        description="Keep this prompt without sending it"
        icon={<SquarePenIcon size={13} />}
        shortcut={enterHint({ meta: true })}
        onClick={pick(onSaveDraft)}
      />
      {saveTodo && (
        <ContextMenuItem
          label="Save as to-do"
          description={saveTodo.hint}
          icon={<ListChecks size={13} strokeWidth={1.5} />}
          onClick={pick(saveTodo.run)}
        />
      )}
      {onSendElsewhere && (
        <ContextMenuItem
          label="Send to another tab"
          description="Pick a tab in this or another open project"
          icon={<ForwardIcon size={13} />}
          onClick={pick(onSendElsewhere)}
        />
      )}
      {onSendInFork && (
        <ContextMenuItem
          label="Send in a fork"
          description="Ask in a copy of this conversation"
          icon={<GitFork size={13} strokeWidth={1.5} />}
          onClick={pick(onSendInFork)}
        />
      )}
      {onRunInDuplicates && (
        <DuplicatesMenuItem count={dupes} onCount={onDupes} onRun={pick(() => onRunInDuplicates(dupes))} />
      )}
    </>
  );
}
