import { memo, type ReactNode } from "react";

export type ChatViewStep = { title: string; body: ReactNode };

type Props = {
  steps: ChatViewStep[];
  active: number;
  round: number;
  fillMs: number | null;
  fillRunning: boolean;
  onPick: (step: number) => void;
};

// The story's steps beside the window. The one playing is lit, with a bar that
// fills for as long as it lasts; any step can be clicked to show it.
export const ChatViewSteps = memo(function ChatViewSteps({ steps, active, round, fillMs, fillRunning, onPick }: Props) {
  return (
    <ol aria-label="What the window shows" className="flex flex-col gap-1">
      {steps.map(({ title, body }, i) => {
        const on = i === active;
        const done = i < active;
        return (
          <li key={title}>
            <button
              type="button"
              onClick={() => onPick(i)}
              aria-current={on ? "step" : undefined}
              className={`grid w-full cursor-pointer grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                on ? "bg-gray-100 dark:bg-white/[0.07]" : "hover:bg-gray-50 dark:hover:bg-white/[0.04]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                  on || done
                    ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                    : "bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-gray-400"
                }`}
              >
                {i + 1}
              </span>
              <span className="flex flex-col gap-0.5">
                <span
                  className={`text-[15px] font-semibold ${on ? "text-gray-900 dark:text-white" : "text-gray-700 dark:text-gray-300"}`}
                >
                  {title}
                </span>
                <span
                  className={`text-sm leading-snug ${on ? "text-gray-600 dark:text-gray-300" : "text-gray-500 dark:text-gray-400"}`}
                >
                  {body}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-2 block h-0.5 overflow-hidden rounded-full ${on && fillMs !== null ? "bg-gray-200 dark:bg-white/10" : ""}`}
                >
                  {on && fillMs !== null && (
                    <span
                      key={`${round}-${i}`}
                      className="block h-full origin-left bg-gray-900 dark:bg-white"
                      style={{
                        animation: `demo-step-fill ${fillMs}ms linear forwards`,
                        animationPlayState: fillRunning ? "running" : "paused",
                      }}
                    />
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
});
