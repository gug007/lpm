import { isMac } from "../../platform";
import { BTN_PRIMARY, BTN_SECONDARY_SM } from "../ui/buttons";

const STEP = "flex gap-3";
const NUMBER =
  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-active)] text-[11px] font-semibold text-[var(--text-secondary)]";

// Import from Chrome, first step: export the passwords in Chrome, then choose
// the file it saved.
export function ChromeImportStart({
  busy,
  error,
  onOpenChrome,
  onChoose,
}: {
  busy: boolean;
  error: string;
  onOpenChrome: () => void;
  onChoose: () => void;
}) {
  return (
    <ol className="flex flex-col gap-4 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
      <li className={STEP}>
        <span className={NUMBER}>1</span>
        <div className="flex flex-col items-start gap-2">
          <span>
            In Chrome, open Password Manager › Settings and choose Export
            passwords. Chrome asks for{" "}
            {isMac ? "your Mac password" : "your computer’s password"}, then
            saves “Chrome Passwords.csv”.
          </span>
          <button
            type="button"
            className={BTN_SECONDARY_SM}
            onClick={onOpenChrome}
          >
            Open Chrome’s password settings
          </button>
        </div>
      </li>
      <li className={STEP}>
        <span className={NUMBER}>2</span>
        <div className="flex flex-col items-start gap-2">
          <span>
            Choose that file. lpm reads it once, now, and shows you its sites to
            pick from.
          </span>
          <button
            type="button"
            className={BTN_PRIMARY}
            disabled={busy}
            onClick={onChoose}
          >
            {busy ? "Reading…" : "Choose the file…"}
          </button>
          {error && (
            <span role="alert" className="text-[12px] text-[var(--accent-red)]">
              {error}
            </span>
          )}
        </div>
      </li>
    </ol>
  );
}
