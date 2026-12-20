import { useEffect, useRef } from "react";
import { isThreadUnread, jobThreadTail, type JobThread } from "../../../jobsFormat";

// A reply that lands while its conversation is open on screen has been read, so
// leaving the page doesn't find the job unread for it.
export function useThreadSeen(
  thread: JobThread | undefined,
  onSeenUpTo: ((at: number) => void) | undefined,
) {
  const latest = useRef(onSeenUpTo);
  latest.current = onSeenUpTo;
  const watching = onSeenUpTo !== undefined;
  const tailAt = thread ? jobThreadTail(thread).at : undefined;
  const unread = thread !== undefined && isThreadUnread(thread);
  useEffect(() => {
    if (watching && tailAt !== undefined && unread) latest.current?.(tailAt);
  }, [watching, tailAt, unread]);
}
