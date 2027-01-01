import { useEffect, useState } from "react";
import { Row, TIME_INPUT_CLASS } from "./JobFormRows";
import { MailAccountPicker } from "./MailAccountPicker";
import { MailConnectModal } from "./MailConnectModal";
import { MailMatches } from "./MailMatches";
import type { JobComputer } from "./useJobComputer";
import { useJobMailAccounts } from "./useJobMailAccounts";
import { useMailMatches } from "./useMailMatches";
import { useMailStatus } from "../../../store/mailStatus";
import type { JobDraft } from "../../../jobsFormat";
import type { MailAccount } from "../../settings/mailCommands";

const TEXT_CLASS = `${TIME_INPUT_CLASS} min-w-0 flex-1 placeholder:text-[var(--text-muted)]`;

const TEXT_PROPS = { spellCheck: false, autoCapitalize: "off", autoCorrect: "off", className: TEXT_CLASS };

// What an arriving email has to match, and the account it comes to: one of
// those connected on the computer the automation runs on, or a new one. On a
// computer that can't be asked for its accounts, the name is typed instead.
export function MailEventRows({
  draft,
  patch,
  computer,
}: {
  draft: JobDraft;
  patch: (values: Partial<JobDraft>) => void;
  computer: JobComputer;
}) {
  const { slug, reachable } = computer;
  const accounts = useJobMailAccounts(computer);
  const refresh = useMailStatus((s) => s.refresh);
  const [connecting, setConnecting] = useState(false);
  const matches = useMailMatches(slug, draft.eventSearch, draft.eventAccount, accounts);

  useEffect(() => {
    if (reachable) void refresh(slug);
  }, [refresh, slug, reachable]);

  const added = (account: MailAccount) => {
    setConnecting(false);
    patch({ eventAccount: account.name });
    void refresh(slug);
  };

  return (
    <>
      {accounts?.length === 0 && (
        <Row label="Gmail">
          <span className="flex items-center gap-3 text-[13px]">
            <span className="text-[var(--accent-amber-text)]">Not connected</span>
            <button
              type="button"
              onClick={() => setConnecting(true)}
              aria-label="Connect Gmail"
              className="font-medium text-[var(--accent-cyan-text)] hover:underline"
            >
              Connect
            </button>
          </span>
        </Row>
      )}
      {accounts === null && (
        <Row label="Gmail">
          <span className="text-[13px] text-[var(--text-muted)]">Can't check on {computer.name}</span>
        </Row>
      )}
      <Row label="Matching">
        <input
          {...TEXT_PROPS}
          aria-label="Matching"
          value={draft.eventSearch}
          placeholder="Any email"
          onChange={(e) => patch({ eventSearch: e.target.value })}
        />
      </Row>
      {matches && <MailMatches matches={matches} />}
      <Row label="Account">
        {accounts === null ? (
          <input
            {...TEXT_PROPS}
            aria-label="Account"
            value={draft.eventAccount}
            placeholder="Any account"
            onChange={(e) => patch({ eventAccount: e.target.value })}
          />
        ) : (
          <MailAccountPicker
            value={draft.eventAccount}
            accounts={accounts}
            onChange={(eventAccount) => patch({ eventAccount })}
            onConnect={() => setConnecting(true)}
          />
        )}
      </Row>
      <MailConnectModal
        open={connecting}
        computer={computer}
        onClose={() => setConnecting(false)}
        onAdded={added}
      />
    </>
  );
}
