import { useEffect, useState } from "react";
import { useConversationScope } from "./conversationScope";

// Whether `raw` names a file, once the project or the disk answers; an empty
// `raw` asks nothing.
export function useIsFile(raw: string, bare: boolean): boolean {
  const { isFile } = useConversationScope();
  const [answer, setAnswer] = useState<{ raw: string; file: boolean } | null>(null);
  useEffect(() => {
    if (!raw) return;
    let current = true;
    void isFile({ raw, line: 0, col: 0, bare }).then((file) => {
      if (current) setAnswer({ raw, file });
    });
    return () => {
      current = false;
    };
  }, [raw, bare, isFile]);
  return answer?.raw === raw && answer.file;
}
