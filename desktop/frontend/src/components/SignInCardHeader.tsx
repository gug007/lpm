import { LogIn, Terminal } from "lucide-react";
import { revealTerminal } from "../revealTerminal";
import type { SignInRequest } from "../signin";
import { useTerminalTitles } from "../store/terminalTitles";
import { BTN_SECONDARY_SM } from "./ui/buttons";
import { FLOATING_CARD_TILE } from "./ui/floatingCard";

// What an agent wants to sign in to, and from where: its project, its tab when
// that has a name of its own, and a way to go there with the card left open.
export function SignInCardHeader({
  request,
  title,
  project,
  waiting,
}: {
  request: SignInRequest;
  title: string;
  /** Its project, as the sidebar names it. */
  project: string;
  waiting: number;
}) {
  const { agent, browser, machine, pane } = request;
  const tab = useTerminalTitles((s) => (pane && s.byProject[request.project]?.[pane]) || "");
  const from = tab && tab !== agent ? `${project} › ${tab}` : project;
  return (
    <div className="flex items-center gap-2.5">
      <span className={FLOATING_CARD_TILE}>
        <LogIn size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <h2
          id="signin-request-title"
          className="text-sm font-semibold text-[var(--text-primary)]"
        >
          {title}
        </h2>
        <p className="truncate text-[11px] text-[var(--text-muted)]">
          {[
            from,
            machine || (browser === "my-chrome" ? "your Chrome" : "agent browser"),
            waiting > 0 ? `${waiting} more waiting` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      {pane && (
        <button
          type="button"
          className={`${BTN_SECONDARY_SM} flex shrink-0 items-center gap-1.5`}
          onClick={() => void revealTerminal(request.project, pane)}
        >
          <Terminal size={13} />
          Show agent
        </button>
      )}
    </div>
  );
}
