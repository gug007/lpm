import type { ReactNode } from "react";
import type { RunMode } from "./actionInference";
import type { Shape } from "./actionShape";
import { CmdChip } from "./CmdChip";

// The whole configuration restated as one plain sentence, so the pickers above
// always resolve to something a first-time user can read back.
export function ActionSentence({
  shape,
  label,
  display,
  runMode,
  reuse,
  confirm,
  cmd,
  optionCount,
  questionCount,
  promptFor,
  menuName,
}: {
  shape: Shape;
  label: ReactNode;
  display: "header" | "footer";
  runMode: RunMode;
  reuse: boolean;
  confirm: boolean;
  cmd: string;
  optionCount: number;
  questionCount: number;
  promptFor: string | null;
  // The button whose menu it is an option in.
  menuName?: string | null;
}) {
  const place = menuName ? `the ${menuName} menu` : display === "footer" ? "the footer bar" : "the header";
  const trimmed = cmd.trim();
  const name = <strong className="font-medium text-[var(--text-primary)]">{label}</strong>;
  const plural = optionCount === 1 ? "" : "s";

  if (shape === "dropdown") {
    return (
      <>
        {name} sits in {place} and opens a menu of{" "}
        {optionCount > 0
          ? `${optionCount} command${plural}`
          : "the commands you add"}
        .
      </>
    );
  }
  if (!trimmed) {
    return (
      <>
        {name} sits in {place}. Add a command to see what a click will do.
      </>
    );
  }
  const chip = <CmdChip cmd={trimmed} />;
  const clause =
    runMode === "terminal" ? (
      reuse ? (
        promptFor ? (
          <>
            run {chip}, reusing the same terminal and sending {promptFor}{" "}
            your prompt
          </>
        ) : (
          <>run {chip}, reusing the same terminal each time</>
        )
      ) : promptFor ? (
        <>
          open a new terminal, run {chip}, and send {promptFor} your prompt
        </>
      ) : (
        <>open a new terminal and run {chip}</>
      )
    ) : runMode === "once" ? (
      <>run {chip} and show the output in a pop-up</>
    ) : runMode === "command" ? (
      <>type {chip} into your current terminal</>
    ) : (
      <>run {chip} quietly in the background</>
    );
  return (
    <>
      Click {name} in {place} to {clause}.
      {shape === "split" &&
        (optionCount > 0 ? (
          <>
            {" "}
            The arrow next to it holds {optionCount} more command{plural}.
          </>
        ) : (
          <> The arrow next to it opens the menu options you add.</>
        ))}
      {questionCount > 0 && (
        <>
          {" "}
          It asks for {questionCount === 1 ? "a value" : `${questionCount} values`}{" "}
          first and fills {questionCount === 1 ? "it" : "them"} into the command.
        </>
      )}
      {confirm && <> It asks for confirmation first.</>}
    </>
  );
}
