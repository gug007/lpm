import { useState } from "react";
import { modalErrorBannerClass } from "../../forms/styles";
import { noAnswerReason } from "../../peer/noAnswer";
import { useMachineWords } from "../settings/useMachineWords";
import { BTN_SECONDARY } from "../ui/buttons";

/** A machine's phones couldn't be read: why, and another try. */
export function MobileUnread({
  error,
  stale,
  onRetry,
}: {
  error: unknown;
  /** What it said before is still shown below, dimmed. */
  stale: boolean;
  onRetry: () => Promise<unknown>;
}) {
  const { thisMachine, ThisMachine } = useMachineWords();
  const [trying, setTrying] = useState(false);
  const retry = async () => {
    setTrying(true);
    await onRetry();
    setTrying(false);
  };
  const text = [
    `Couldn't read ${thisMachine}'s phones.`,
    noAnswerReason(error, ThisMachine),
    stale && "What it said last is below.",
  ];
  return (
    <div className={`mt-6 space-y-3 ${stale ? "mb-5" : ""}`}>
      <p role="alert" className={modalErrorBannerClass}>
        {text.filter(Boolean).join(" ")}
      </p>
      <button type="button" onClick={() => void retry()} disabled={trying} className={BTN_SECONDARY}>
        {trying ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
