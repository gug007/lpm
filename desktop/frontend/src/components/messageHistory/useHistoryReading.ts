import { useCallback, useEffect, useState } from "react";
import type { HistoryMessage } from "../../store/messageHistory";

export interface HistoryReading {
  // The highlighted prompt doesn't fit its row.
  cut: boolean;
  // It is shown whole, in place.
  open: boolean;
  show: (id: string, open: boolean) => void;
  report: (id: string, cut: boolean) => void;
}

// Reading the highlighted prompt whole, in the list. It closes once another row
// is highlighted.
export function useHistoryReading(message: HistoryMessage | null): HistoryReading {
  const id = message?.id ?? null;
  const [openId, setOpenId] = useState<string | null>(null);
  const [cutId, setCutId] = useState<string | null>(null);

  useEffect(() => {
    setOpenId((open) => (open === id ? open : null));
  }, [id]);

  const show = useCallback((row: string, open: boolean) => setOpenId(open ? row : null), []);
  const report = useCallback(
    (row: string, cut: boolean) => setCutId((was) => (cut ? row : was === row ? null : was)),
    [],
  );
  return { cut: id !== null && cutId === id, open: id !== null && openId === id, show, report };
}
