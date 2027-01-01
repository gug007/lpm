import { useMemo } from "react";
import { findRisk } from "./terminal/commandDetect";

/** A command an agent asks to run, with the part that can't be undone in amber. */
export function CommandText({ text }: { text: string }) {
  const risk = useMemo(() => findRisk(text), [text]);
  if (!risk) return text;
  return (
    <>
      {text.slice(0, risk.start)}
      <span className="text-[var(--accent-amber-text)]">{text.slice(risk.start, risk.end)}</span>
      {text.slice(risk.end)}
    </>
  );
}
