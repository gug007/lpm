import type { AccountLimit } from "../accountLimit";

const TONES: Record<AccountLimit["tone"], string> = {
  red: "text-[var(--accent-red-text)]",
  amber: "text-[var(--accent-amber-text)]",
};

/** "5-hour limit hit, resets in 1h 45m" under an account in a menu. */
export function AccountLimitLine({ limit, className = "" }: { limit: AccountLimit; className?: string }) {
  return (
    <span className={`text-[10px] font-normal leading-[15px] tabular-nums ${TONES[limit.tone]} ${className}`}>
      {limit.text}
    </span>
  );
}
