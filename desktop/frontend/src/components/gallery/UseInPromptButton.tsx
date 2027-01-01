import { useRef, useState } from "react";
import { AtSign } from "lucide-react";
import { PickAgentMenu } from "../browser/PickAgentMenu";
import { ChevronDownIcon } from "../icons";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import type { PromptWay } from "./usePromptWay";

/** The viewer's Use in prompt, and what it does under it. While it starts an
 *  agent, its end lists the project's others. */
export function UseInPromptButton({ way, onUsed }: { way: PromptWay; onUsed: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [choosing, setChoosing] = useState(false);
  const others = way.starts.length > 1;

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border)] px-[18px] pb-4 pt-3.5">
      <div
        ref={boxRef}
        className={`flex h-8 items-center overflow-hidden rounded-lg text-[12px] font-medium ${BTN_PRIMARY_TONE} ${way.ready ? "" : "opacity-40"}`}
      >
        <button
          type="button"
          onClick={() => way.use() && onUsed()}
          disabled={!way.ready}
          className={`flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 disabled:cursor-default ${others ? "pl-7" : ""}`}
        >
          <AtSign size={13} strokeWidth={2.2} className="shrink-0" />
          <span className="truncate">{way.label}</span>
        </button>
        {others && (
          <button
            type="button"
            onClick={() => setChoosing(!choosing)}
            aria-haspopup="menu"
            aria-expanded={choosing}
            aria-label="Choose another agent to start"
            title="Choose another agent to start"
            className="flex h-[18px] w-[29px] shrink-0 items-center justify-center border-l border-current/20 [&>svg]:h-3.5 [&>svg]:w-3.5"
          >
            <ChevronDownIcon />
          </button>
        )}
      </div>
      <p className="text-center text-[11px] leading-[1.45] text-[var(--text-muted)]">{way.hint}</p>
      {choosing && others && boxRef.current && (
        <PickAgentMenu
          anchor={boxRef.current}
          choices={way.starts}
          target={way.start}
          label="Start in a new tab"
          onChoose={(id) => {
            way.choose(id);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}
