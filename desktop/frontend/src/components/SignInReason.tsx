import type { SignInRequest } from "../signin";
import { Tooltip } from "./ui/Tooltip";

// Why the agent asks, in its words, and the page it means to open, so one can
// be checked against the other. Signing in opens the whole site to it, which
// the hover says, with the address in full.
export function SignInReason({ request, who }: { request: SignInRequest; who: string }) {
  const { reason, site } = request;
  const address = request.address && request.address !== site ? request.address : "";
  if (!reason && !address) return null;
  return (
    <figure className="rounded-lg bg-[var(--bg-primary)] px-3 py-2">
      {reason && (
        <blockquote className="max-h-28 overflow-y-auto whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--text-primary)]">
          {`“${reason}”`}
        </blockquote>
      )}
      <figcaption
        className={`flex min-w-0 text-[11px] text-[var(--text-muted)] ${reason ? "mt-0.5" : ""}`}
      >
        <span className="shrink-0 whitespace-pre">
          {address ? `${reason ? `— ${who}, to` : "To"} open ` : `— ${who}`}
        </span>
        {address && (
          <Tooltip
            content={
              <span className="flex max-w-[420px] flex-col gap-1">
                <span className="break-all">{address}</span>
                <span className="opacity-70">{`Signing in lets agents use all of ${site}, not only this page.`}</span>
              </span>
            }
          >
            <span tabIndex={0} className="min-w-0 truncate text-[var(--text-secondary)]">
              {address}
            </span>
          </Tooltip>
        )}
      </figcaption>
    </figure>
  );
}
