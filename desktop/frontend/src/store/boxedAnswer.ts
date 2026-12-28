import { useEffect, useRef } from "react";

const boxes = new Map<string, () => Promise<boolean>>();

/** `send` puts what's written in a terminal's message box into the question it's
 *  for: false when the question didn't take it. */
export function useBoxedAnswer(terminalId: string, send: () => Promise<boolean>): void {
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    const box = () => latest.current();
    boxes.set(terminalId, box);
    return () => {
      if (boxes.get(terminalId) === box) boxes.delete(terminalId);
    };
  }, [terminalId]);
}

export const sendBoxedAnswer = (terminalId: string): Promise<boolean> => boxes.get(terminalId)?.() ?? Promise.resolve(true);
