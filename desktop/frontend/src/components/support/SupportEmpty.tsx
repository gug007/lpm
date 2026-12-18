import { FlaskConical, GitPullRequest, Search, Wrench, type LucideIcon } from "lucide-react";
import { BTN_SECONDARY } from "../ui/buttons";

interface Ability {
  icon: LucideIcon;
  title: string;
  detail: string;
  done?: boolean;
}

const ABILITIES: Ability[] = [
  { icon: Search, title: "Find the cause", detail: "Reads lpm's source code and, with your OK, its log" },
  { icon: FlaskConical, title: "Reproduce it", detail: "Proves the bug with a test, in a separate copy of lpm" },
  { icon: Wrench, title: "Fix it", detail: "Changes the code and runs lpm's tests and checks" },
  {
    icon: GitPullRequest,
    title: "Open a pull request",
    detail: "You read it first. Nothing is posted until you say so",
    done: true,
  },
];

const TILE = "flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px]";

// What support can do, in the space the chat will fill: the agent named is the
// one the composer below will start.
export function SupportEmpty({
  agent,
  isDefault,
  noAgent,
  onOpenIssue,
}: {
  agent: string;
  isDefault: boolean;
  noAgent: boolean;
  onOpenIssue: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-8 py-6">
      <div className="flex w-full max-w-[540px] flex-col gap-[22px]">
        <div className="flex flex-col gap-1.5">
          <h3 className="text-[21px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">What's going on?</h3>
          <p className="text-[13.5px] leading-[1.55] text-[var(--text-muted)]">
            {noAgent ? (
              <>
                Support works with an agent on this computer: Claude Code, Codex, Gemini or OpenCode. None is installed
                yet, so for now open an issue and the team will take it from there.
              </>
            ) : (
              <>
                Describe a bug, an idea or a question. Support works with your {isDefault ? "default agent, " : "own "}
                <span className="text-[var(--text-primary)]">{agent}</span>
                {isDefault && ","} on this computer, so it can:
              </>
            )}
          </p>
        </div>

        <ul className="flex flex-col gap-3.5">
          {ABILITIES.map(({ icon: Icon, title, detail, done }) => (
            <li key={title} className="flex items-center gap-3.5">
              <span
                aria-hidden="true"
                className={`${TILE} ${
                  done
                    ? "bg-[color-mix(in_srgb,var(--accent-green)_12%,transparent)] text-[var(--accent-green-text)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-green)_25%,transparent)]"
                    : "bg-[var(--bg-secondary)] text-[var(--text-secondary)] shadow-[inset_0_0_0_1px_var(--border)]"
                }`}
              >
                <Icon size={16} strokeWidth={1.9} />
              </span>
              <span>
                <span className="block text-[13.5px] font-semibold text-[var(--text-primary)]">{title}</span>
                <span className="mt-0.5 block text-[12.5px] text-[var(--text-muted)]">{detail}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-4 border-t border-[var(--border)] pt-[18px]">
          <p className="flex-1 text-[12.5px] leading-normal text-[var(--text-muted)]">
            It never touches your projects and asks before reading anything of yours. Rather just tell the team?
          </p>
          <button type="button" onClick={onOpenIssue} className={`${BTN_SECONDARY} shrink-0`}>
            Open an issue instead
          </button>
        </div>
      </div>
    </div>
  );
}
