import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { BTN_SECONDARY } from "./ui/buttons";

// Cancel comes up right where Allow was, so the second click of a double-click
// lands on it.
const DOUBLE_CLICK_MS = 500;

// lpm typing the saved login in. Cancel goes once it's too late to stop: the
// agent is about to be signed in.
export function SignInFilling({
  waiter,
  busy,
  onCancel,
}: {
  waiter: string;
  busy: boolean;
  onCancel?: () => void;
}) {
  const settled = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => (settled.current = true), DOUBLE_CLICK_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="flex min-w-0 flex-[1_1_200px] items-center gap-2 text-[12px] text-[var(--text-muted)]">
        <Loader2 size={13} className="shrink-0 animate-spin" />
        {`lpm is typing the saved login in. ${waiter} only hears whether it worked.`}
      </p>
      {onCancel && (
        <button
          type="button"
          disabled={busy}
          onClick={() => settled.current && onCancel()}
          className={BTN_SECONDARY}
        >
          Cancel
        </button>
      )}
    </div>
  );
}
