import { useState } from "react";
import { MessageMarkdown } from "../MessageMarkdown";

const LONG_LINES = 8;
const LONG_CHARS = 480;

// The agent's last answer, its first lines until asked for whole.
export function TodoResultAnswer({ answer }: { answer: string | null | undefined }) {
  const [whole, setWhole] = useState(false);
  if (answer === undefined) return <p className="text-[12px] text-[var(--text-muted)]">Reading its answer…</p>;
  if (answer === null) return null;
  const long = answer.split("\n").length > LONG_LINES || answer.length > LONG_CHARS;
  const folded = long && !whole;
  return (
    <div className="flex flex-col gap-1">
      <div className={folded ? "max-h-40 overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)]" : ""}>
        <MessageMarkdown text={answer} />
      </div>
      {long && (
        <button
          type="button"
          onClick={() => setWhole((on) => !on)}
          className="self-start text-[12px] font-medium text-[var(--accent-blue)] hover:underline"
        >
          {whole ? "Show less" : "Show all"}
        </button>
      )}
    </div>
  );
}
