import { memo } from "react";
import { EyeOff } from "lucide-react";
import { BranchIcon } from "../icons";
import { providerMeta } from "../../agentStatus";
import { accountLabel, MAIN_LOGIN } from "../../claudePoolText";
import { relativeTime, shortStamp } from "../../relativeTime";
import { echoesTitle } from "../../sessionText";
import type { SessionRow } from "../../agentSessions";
import { codexAccountLabel } from "../../store/codexAccounts";
import type { CodexAccount } from "../../types";
import { Tooltip } from "../ui/Tooltip";

interface ResumeSessionRowProps {
  row: SessionRow;
  // Names the account a Codex conversation resumes on; undefined until known.
  codexAccounts?: CodexAccount[];
  active: boolean;
  domId: string;
  onHover: (key: string) => void;
  onPick: (row: SessionRow) => void;
  onHide?: (row: SessionRow) => void;
}

const HIDE_TOOLTIP_DELAY_MS = 300;
const HIDE_TOOLTIP = (
  <span className="flex flex-col">
    Hide from this list
    <span className="text-[var(--text-muted)]">The conversation is kept</span>
  </span>
);

// The opening prompt, dropped when it only restates the title — agents name a
// session after its first prompt, so the two are often the same words.
function detailOf(row: SessionRow): string {
  return echoesTitle(row.title, row.preview) ? "" : row.preview;
}

// The added account a conversation is on, by name; the main login goes unsaid.
function accountOf(row: SessionRow, codexAccounts?: CodexAccount[]): string | undefined {
  if (!row.account || row.account === MAIN_LOGIN) return undefined;
  if (row.provider !== "codex") return accountLabel(row.account);
  return codexAccounts && codexAccountLabel(row.account, { accounts: codexAccounts });
}

// One conversation. The whole row is the button; the age gives up its slot to
// the hide control on hover, so nothing shifts and no text sits underneath.
export const ResumeSessionRow = memo(function ResumeSessionRow({
  row,
  codexAccounts,
  active,
  domId,
  onHover,
  onPick,
  onHide,
}: ResumeSessionRowProps) {
  const meta = providerMeta(row.provider ?? "unknown");
  const openInTab = row.openInTerminalId !== undefined;
  const detail = detailOf(row);
  const dated = row.updatedAt > 0;
  const account = accountOf(row, codexAccounts);

  return (
    <div
      id={domId}
      role="option"
      aria-selected={active}
      onMouseEnter={() => onHover(row.key)}
      className={`group relative flex scroll-mt-8 items-center gap-3 rounded-lg px-2.5 py-2 transition-colors ${
        active
          ? "bg-[var(--bg-active)] ring-1 ring-inset ring-[var(--accent-blue)]"
          : "hover:bg-[var(--bg-hover)]"
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={() => onPick(row)}
        className="min-w-0 flex-1 text-left focus-visible:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            title={row.title}
            className="min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]"
          >
            {row.title}
          </span>
          {openInTab && (
            <span className="shrink-0 rounded bg-[var(--accent-green)]/15 px-1.5 py-px text-[10px] text-[var(--accent-green)]">
              In a tab
            </span>
          )}
        </span>
        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] leading-snug text-[var(--text-muted)]">
          <span
            aria-hidden
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: meta.color }}
          />
          <span className="shrink-0 text-[var(--text-secondary)]">{meta.short}</span>
          {account && (
            <span className="shrink-0" title={`Resumes on this ${meta.short} account`}>
              · {account}
            </span>
          )}
          {row.gitBranch && (
            <span className="flex min-w-0 max-w-[35%] items-center gap-1">
              <span aria-hidden>·</span>
              <span className="shrink-0">
                <BranchIcon size={10} />
              </span>
              <span className="truncate">{row.gitBranch}</span>
            </span>
          )}
          {/* Ahead of the prompt, and never truncated: when it lands after text
              that runs long it's the first thing the ellipsis eats. */}
          {dated && <span className="shrink-0">· {shortStamp(row.updatedAt)}</span>}
          {detail && (
            <span title={detail} className="min-w-0 truncate">
              · {detail}
            </span>
          )}
        </span>
      </button>

      <time
        dateTime={dated ? new Date(row.updatedAt).toISOString() : undefined}
        className={`w-9 shrink-0 text-right text-[10px] tabular-nums text-[var(--text-muted)] transition-opacity ${
          onHide ? (active ? "opacity-0" : "group-hover:opacity-0") : ""
        }`}
      >
        {dated ? relativeTime(Math.floor(row.updatedAt / 1000)) : "—"}
      </time>

      {onHide && (
        <span
          className={`absolute right-2.5 top-1/2 flex -translate-y-1/2 transition group-hover:pointer-events-auto group-hover:opacity-100 ${
            active ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <Tooltip content={HIDE_TOOLTIP} side="bottom" align="end" flip delay={HIDE_TOOLTIP_DELAY_MS}>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => onHide(row)}
              aria-label={`Hide ${row.title} from this list`}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <EyeOff size={13} aria-hidden="true" />
            </button>
          </Tooltip>
        </span>
      )}
    </div>
  );
});
