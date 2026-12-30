import { plural } from "../projectArchive";
import { AccountConversationsOption } from "./AccountConversationsOption";

interface AccountConversationsChoiceProps {
  count: number;
  // The account they would move to, by name.
  moveTo: string;
  keep: boolean;
  onKeep: (keep: boolean) => void;
}

/** What happens to the conversations on an account that is being removed. */
export function AccountConversationsChoice({ count, moveTo, keep, onKeep }: AccountConversationsChoiceProps) {
  const one = count === 1;
  const heading = `${plural(count, "conversation")} on this account`;
  const them = one ? "it" : "them";
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-xs font-medium text-[var(--text-primary)]">{heading}</div>
      <div
        role="radiogroup"
        aria-label={heading}
        className="divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)]"
      >
        <AccountConversationsOption
          label={`Move ${them} to ${moveTo}`}
          detail={`You can still resume ${them}`}
          picked={keep}
          onPick={() => onKeep(true)}
        />
        <AccountConversationsOption
          label={`Delete ${them}`}
          detail={`${one ? "It" : "They"} can't be brought back`}
          picked={!keep}
          onPick={() => onKeep(false)}
        />
      </div>
    </div>
  );
}
