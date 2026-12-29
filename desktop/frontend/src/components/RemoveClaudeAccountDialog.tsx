import { useEffect, useState } from "react";
import { projectsOn } from "../accountProjects";
import { MAIN_LOGIN, MAIN_LOGIN_NAME } from "../claudePoolText";
import { effectiveChoice } from "../claudeProjectPool";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { projectNames } from "../projectNames";
import { useAppStore } from "../store/app";
import type { ClaudeAccount } from "../types";
import { AccountConversationsChoice } from "./AccountConversationsChoice";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface RemoveClaudeAccountDialogProps {
  account: ClaudeAccount;
  // The paired machine's slug; null for this computer.
  host: string | null;
  nameOf: (id: string) => string;
  // How many conversations are on the account; null from a machine too old to
  // move them, which deletes them with it.
  conversations: (id: string) => Promise<number | null>;
  onCancel: () => void;
  onRemove: (keepConversations: boolean) => void;
}

/** "Remove Work?": what its projects use instead, and what becomes of the
 *  conversations on it. */
export function RemoveClaudeAccountDialog({
  account,
  host,
  nameOf,
  conversations,
  onCancel,
  onRemove,
}: RemoveClaudeAccountDialogProps) {
  const projects = useAppStore((s) => s.projects);
  const [count, setCount] = useState<number | null>();
  const [keep, setKeep] = useState(true);

  useEffect(() => {
    let alive = true;
    void conversations(account.id).then((n) => alive && setCount(n));
    return () => {
      alive = false;
    };
    // Read once, for the account the dialog opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id]);

  const main = nameOf(MAIN_LOGIN);
  const using = (kind: "pin" | "list") =>
    projectsOn(host, projects)
      .filter((p) => {
        const choice = effectiveChoice(p, projects);
        if (choice.kind === "pin") return kind === "pin" && choice.id === account.id;
        return kind === "list" && choice.kind === "list" && choice.ids.includes(account.id);
      })
      .map((p) => displayNameForProjectName(p.name, projects));
  const always = using("pin");
  const turns = using("list");
  const named = (names: string[]) => (
    <span className="font-medium text-[var(--text-primary)]">{projectNames(names)}</span>
  );
  const asks = !!count;

  return (
    <ConfirmDialog
      open={count !== undefined}
      title={`Remove ${account.label}?`}
      variant="destructive"
      confirmLabel={asks && !keep ? "Remove and delete" : "Remove"}
      widthClassName="w-[400px]"
      body={
        <>
          It will be signed out.
          {always.length > 0 && (
            <>
              {" "}
              {named(always)} will use {main === MAIN_LOGIN_NAME ? "your main Claude login" : main} instead.
            </>
          )}
          {turns.length > 0 && (
            <>
              {" "}
              {named(turns)} will keep {turns.length === 1 ? "its" : "their"} other accounts.
            </>
          )}
          {count === null && (
            <>
              {" "}
              <span className="font-medium text-[var(--text-primary)]">
                The Claude conversations on it will be deleted
              </span>{" "}
              from {host ? "that computer" : "this computer"}. They can't be brought back.
            </>
          )}
          {asks && <AccountConversationsChoice count={count} moveTo={main} keep={keep} onKeep={setKeep} />}
        </>
      }
      onCancel={onCancel}
      onConfirm={() => onRemove(asks && keep)}
    />
  );
}
