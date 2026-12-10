import Link from "next/link";
import { QuickAnswer } from "@/components/vs/quick-answer";
import { LIMIT_CALCULATOR_PATH, STATUSLINE_PATH } from "@/lib/links";
import CheckUsageTable from "./check-usage-table";
import { INLINE_CODE, TEXT_LINK } from "./page-styles";

export default function UsageLeft() {
  return (
    <div id="check-usage">
      <QuickAnswer question="How to check how much Claude Code usage you have left">
        <p>
          Run <code className={INLINE_CODE}>/usage</code> in Claude Code. On a
          Claude plan it shows how much of your 5-hour and weekly limits
          you&apos;ve used, with the time each one resets and a breakdown of
          what used them. claude.ai shows the same bars under Settings &gt;
          Usage, and they include your chats there, because every Claude app
          draws on one allowance. <code className={INLINE_CODE}>/status</code>{" "}
          in Claude Code shows your version, model and account, not usage. In
          Codex CLI it&apos;s the other way round:{" "}
          <code className={INLINE_CODE}>/status</code> shows the limits you
          have left.
        </p>
        <CheckUsageTable />
        <p>
          On the free Claude plan there&apos;s no Claude Code, so check
          Settings &gt; Usage on claude.ai; it shows a bar, not a token count.
          To keep both tools in view, lpm shows their limits as live meters,
          tells you whether you&apos;ll run out before the reset, and past 80%
          can remind you when a limit resets. To check a number without the
          app, use the{" "}
          <Link href={LIMIT_CALCULATOR_PATH} className={TEXT_LINK}>
            Claude Code limit calculator
          </Link>
          , or put 5-hour and weekly usage under every prompt with the{" "}
          <Link href={STATUSLINE_PATH} className={TEXT_LINK}>
            statusline editor
          </Link>
          .
        </p>
      </QuickAnswer>
    </div>
  );
}
