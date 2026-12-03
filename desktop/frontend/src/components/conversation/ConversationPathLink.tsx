import type { ReactNode } from "react";
import type { AnswerPath } from "./answerPaths";
import { useConversationScope } from "./conversationScope";
import { useIsFile } from "./useIsFile";

interface ConversationPathLinkProps {
  path: AnswerPath;
  children: ReactNode;
}

// A path the agent wrote, opening as it would from the terminal. A bare file
// name becomes a link once the project turns out to have that file.
export function ConversationPathLink({ path, children }: ConversationPathLinkProps) {
  const { openPath } = useConversationScope();
  const { raw, bare } = path;
  const found = useIsFile(bare ? raw : "", bare);

  if (bare && !found) return <>{children}</>;
  return (
    <a
      href={raw}
      onClick={(e) => {
        e.preventDefault();
        openPath(path);
      }}
      className="cursor-pointer text-[var(--accent-blue,#3b82f6)] hover:underline"
    >
      {children}
    </a>
  );
}
