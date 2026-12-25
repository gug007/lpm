import { useRef } from "react";
import { ChevronDownIcon, MousePointerClickIcon } from "../icons";
import { PickAgentMenu } from "./PickAgentMenu";
import type { PagePick } from "./usePickInBrowser";

interface PickButtonProps {
  pick: PagePick;
  disabled: boolean;
  className: string;
}

const STOP = "Picking: click an element on the page, or Shift-drag an area. Esc stops";
const ON =
  "flex h-7 items-center gap-1.5 text-xs font-medium text-[var(--accent-cyan)] outline-none transition-colors hover:bg-[var(--accent-cyan)]/10 focus-visible:bg-[var(--accent-cyan)]/20 [&>svg]:shrink-0";

/** The browser toolbar's Pick: click an element (or Shift-drag an area) on the
 *  page and it lands in an agent's input with a picture of it. While picking it
 *  says which agent, and opens the list of the others. */
export function PickButton({ pick, disabled, className }: PickButtonProps) {
  const { picking, toggle, target, choices, choose, choosing, setChoosing } = pick;
  const nameRef = useRef<HTMLButtonElement>(null);

  if (!picking) {
    return (
      <button
        className={`${className} disabled:pointer-events-none disabled:opacity-40`}
        onClick={() => void toggle()}
        disabled={disabled}
        aria-pressed={false}
        title="Pick an element to send to the agent"
        aria-label="Pick an element to send to the agent"
      >
        <MousePointerClickIcon />
      </button>
    );
  }

  const name = target && <span className="max-w-32 truncate">To {target.label || "the agent"}</span>;
  const others = choices.length > 1;
  return (
    <div
      role="group"
      aria-label="Picking an element"
      className="flex shrink-0 items-center overflow-hidden rounded-md bg-[var(--accent-cyan)]/15"
    >
      <button
        className={`${ON} [&>svg]:h-4 [&>svg]:w-4 ${others || !name ? "pl-1.5 pr-1.5" : "pl-1.5 pr-2"}`}
        onClick={() => void toggle()}
        aria-pressed
        title={STOP}
        aria-label={others || !target ? "Stop picking" : `Stop picking for ${target.label || "the agent"}`}
      >
        <MousePointerClickIcon />
        {!others && name}
      </button>
      {others && target && (
        <button
          ref={nameRef}
          className={`${ON} pl-0.5 pr-1.5 [&>svg]:h-3 [&>svg]:w-3`}
          onClick={() => setChoosing(!choosing)}
          aria-haspopup="menu"
          aria-expanded={choosing}
          title={`Goes to ${target.label}. Click to send it to another agent`}
          aria-label={`Goes to ${target.label || "the agent"}, choose another agent`}
        >
          {name}
          <ChevronDownIcon />
        </button>
      )}
      {others && choosing && nameRef.current && (
        <PickAgentMenu
          anchor={nameRef.current}
          choices={choices}
          target={target}
          onChoose={(terminalId) => {
            choose(terminalId);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}
