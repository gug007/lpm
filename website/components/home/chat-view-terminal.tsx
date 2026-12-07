import { ChatViewWindow } from "./chat-view-window";

type Tone = "dim" | "ok" | "bad" | "bright";
type Kind = "head" | "result" | "detail";
type Line = { kind: Kind; segs: [text: string, tone?: Tone][] } | null;

const TONE: Record<Tone, string> = {
  dim: "text-[#8a8a8a]",
  ok: "text-[#4ade80]",
  bad: "text-[#f87171]",
  bright: "text-[#f5f5f5]",
};

// Hanging indents, so a line the window wraps continues where Claude Code's would.
const KIND: Record<Kind, string> = {
  head: "pl-[2ch] -indent-[2ch]",
  result: "pl-[5ch] -indent-[3ch]",
  detail: "pl-[5ch]",
};

const LINES: Line[] = [
  { kind: "head", segs: [[">", "dim"], [" the checkout test fails about one run in five. find out why"]] },
  null,
  { kind: "head", segs: [["⏺", "ok"], [" Bash(npm test -- checkout)"]] },
  { kind: "result", segs: [["⎿  "], ["FAIL", "bad"], [" src/cart/checkout.test.ts"]] },
  { kind: "detail", segs: [["✕ applies the discount (31 ms)"]] },
  { kind: "detail", segs: [["… +52 lines (ctrl+o to expand)", "dim"]] },
  { kind: "head", segs: [["⏺", "ok"], [" Read(src/cart/checkout.test.ts)"]] },
  { kind: "result", segs: [["⎿  Read 118 lines"]] },
  { kind: "head", segs: [["⏺", "ok"], [" Update(src/cart/checkout.test.ts)"]] },
  { kind: "result", segs: [["⎿  Updated src/cart/checkout.test.ts with 6 additions and 2 removals"]] },
  { kind: "head", segs: [["⏺", "ok"], [" Bash(npm test -- checkout)"]] },
  { kind: "result", segs: [["⎿  PASS src/cart/checkout.test.ts"]] },
  null,
  {
    kind: "head",
    segs: [["⏺", "bright"], [" Two tests shared one cart, so whichever ran first left items behind. Each test now gets a fresh cart."]],
  },
];

const MONO = "font-mono text-[11px] leading-[1.55] sm:text-xs";

export function ChatViewTerminal() {
  return (
    <ChatViewWindow
      view="terminal"
      label="Claude Code in a terminal finding out why a checkout test fails one run in five"
    >
      <div className={`flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-3.5 pb-2.5 pt-3 ${MONO}`}>
        {LINES.map((line, i) => (
          <div key={i} className={`min-h-[1.55em] whitespace-pre-wrap ${line ? KIND[line.kind] : ""}`}>
            {line?.segs.map(([text, tone], j) => (
              <span key={j} className={tone && TONE[tone]}>
                {text}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className={`mx-3 mb-3 shrink-0 rounded-lg border border-[#3a3a3a] px-2.5 py-1 text-[#8a8a8a] ${MONO}`}>
        {"> "}
        <span className="inline-block h-3.5 w-[7px] translate-y-0.5 bg-[#8a8a8a]" />
      </div>
    </ChatViewWindow>
  );
}
