import { useEffect, useState } from "react";

// The terminal grows to hold the whole question almost at once, where it can.
const GROWS_MS = 1200;

// Says how much of the question's start its terminal has no room to draw.
export function ConversationAskFolded({ rows }: { rows: number }) {
  const [stays, setStays] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setStays(true), GROWS_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!stays) return null;
  return (
    <p className="text-xs text-[var(--accent-amber-text)]">
      The start is cut off: {rows} more {rows === 1 ? "line" : "lines"} above.
    </p>
  );
}
