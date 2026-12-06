import { Check } from "lucide-react";
import type { Step } from "./session-chat";

export const ROW =
  "flex min-h-8 w-full items-center gap-2 px-3 text-left text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50";

const DIFF_TONE = {
  " ": "text-[#b3b3b3]",
  "+": "bg-[rgba(74,222,128,0.12)] text-[#e5e5e5]",
  "-": "bg-[rgba(248,113,113,0.12)] text-[#e5e5e5]",
};

export function StepRow({ step, diffOpen, onDiff }: { step: Step; diffOpen: boolean; onDiff: () => void }) {
  const body = (
    <>
      <Check className="h-3 w-3 shrink-0 text-[#4ade80]" strokeWidth={2.75} aria-hidden />
      <span className="text-[#b3b3b3]">{step.verb}</span>
      <span className="min-w-0 truncate font-mono text-[12px] text-[#e5e5e5]">{step.subject}</span>
      {step.note && <span className="whitespace-nowrap text-[#919191]">· {step.note}</span>}
      {step.added || step.removed ? (
        <span className="whitespace-nowrap font-mono text-[12px] font-semibold">
          {step.added ? <span className="text-[#4ade80]">+{step.added}</span> : null}
          {step.added && step.removed ? " " : null}
          {step.removed ? <span className="text-[#f87171]">−{step.removed}</span> : null}
        </span>
      ) : null}
    </>
  );
  if (!step.diff) return <div className={ROW}>{body}</div>;
  return (
    <>
      <button type="button" aria-expanded={diffOpen} onClick={onDiff} className={`${ROW} hover:bg-white/[0.03]`}>
        {body}
        <span className="flex-1" />
        <span className="text-[11.5px] text-[#919191]">{diffOpen ? "Hide diff" : "Show diff"}</span>
      </button>
      {diffOpen && (
        <div className="mx-3 mb-2.5 overflow-x-auto rounded-lg bg-[#1c1c1c] py-1 font-mono text-[11.5px] leading-[1.6]">
          {step.diff.map((d, i) => (
            <div key={i} className={`whitespace-pre px-2.5 ${DIFF_TONE[d.sign]}`}>
              {`${d.sign} ${String(d.n).padStart(3)}  ${d.text}`}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
