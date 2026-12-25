import { useEffect, useState } from "react";
import { needsAllowing } from "../claudeOrgAccount";
import { MAIN_LOGIN, accountLabel } from "../claudePoolText";
import { accountsToAsk, allowing } from "../claudePoolConsent";
import { sharedChoice } from "../claudeSelection";
import { useAccountUsage } from "../hooks/useAccountUsage";
import { peerSlugOf } from "../peer/markers";
import { projectsText } from "../projectsText";
import { useAppStore } from "../store/app";
import { openClaudeAccountSettings, setClaudeAccountChoice } from "../store/claudeAccountPin";
import { poolForProject, useClaudePoolStore } from "../store/claudePool";
import type { ClaudeAccount } from "../types";
import { ClaudeAccountPoolRow } from "./ClaudeAccountPoolRow";
import { ClaudeAccountSignIn } from "./ClaudeAccountSignIn";
import { useClaudeAccountsSource } from "./settings/useClaudeAccountsSource";
import { Modal } from "./ui/Modal";

/** "Choose accounts…" for a project, or several on one machine: an ordered list
 *  their new Claude sessions take turns on. They never use accounts outside it. */
export function ClaudeAccountPoolDialog() {
  const names = useClaudePoolStore((s) => s.listDialogFor);
  const first = names?.[0] ?? null;
  const close = useClaudePoolStore((s) => s.closeListDialog);
  const consentOpen = useClaudePoolStore((s) => s.consentFor !== null);
  const projects = useAppStore((s) => s.projects);
  const slug = peerSlugOf(first);
  const source = useClaudeAccountsSource(slug);
  const usageOf = useAccountUsage(slug, "claude");
  const [ticked, setTicked] = useState<string[]>([]);
  const [signingIn, setSigningIn] = useState<ClaudeAccount | null>(null);

  useEffect(() => {
    const chosen = projects.filter((p) => names?.includes(p.name));
    const choice = sharedChoice(chosen, projects);
    setTicked(choice?.kind === "list" ? choice.ids : []);
    // Seed once per opening; later project updates must not clobber edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names]);

  if (!names || !first || !source?.pool) return null;
  const { pool, accounts } = source;

  const max = pool.maxMembers;
  const ids = [MAIN_LOGIN, ...accounts.map((a) => a.id)];
  const rows = [...ticked, ...ids.filter((id) => !ticked.includes(id))];
  const nameOf = (id: string) => accountLabel(id, pool, accounts);
  const toggle = (id: string, on: boolean) =>
    setTicked((t) => {
      if (!on) return t.filter((x) => x !== id);
      return t.includes(id) || t.length >= max ? t : [...t, id];
    });
  const move = (i: number, d: -1 | 1) =>
    setTicked((t) => {
      const next = [...t];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
  const several = names.length > 1;
  const current = several ? null : poolForProject(pool, first)?.current;

  // The question Settings asks, then the tick. Switching stays as it is.
  const allow = (id: string) =>
    source.askConsent({ patch: allowing(pool, [id]), members: [id], onDone: () => toggle(id, true) });

  // A list may still name a removed account, and an older machine can't sign
  // its main login in from here.
  const canSignIn = (id: string) => (id === MAIN_LOGIN ? !!source.replacesLogins : ids.includes(id));

  // Every account that may take turns is confirmed as the user's own first,
  // whether or not switching is on yet.
  const save = async () => {
    const chosen = ticked;
    const write = async () => {
      const changed = await setClaudeAccountChoice(names, { kind: "list", ids: chosen });
      if (changed.length === names.length) close();
    };
    const asked = accountsToAsk(pool, chosen);
    if (asked.length > 0) {
      source.askConsent({ patch: allowing(pool, asked), members: asked, onDone: write });
      return;
    }
    await write();
  };

  return (
    <Modal
      open
      onClose={close}
      closeOnEscape={!consentOpen && !signingIn}
      zIndexClassName="z-[55]"
      contentClassName="flex max-h-[94vh] w-[480px] max-w-[92vw] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
    >
      <h3 className="mb-1 text-[15px] font-semibold text-[var(--text-primary)]">Claude accounts for {projectsText(names, projects)}</h3>
      <p className="mb-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
        New sessions start on the first ticked account that is under 90% of its 5-hour and weekly limits.{" "}
        {several ? "These projects only use" : "This project only uses"} the accounts ticked here, up to {max}.
      </p>
      <div className="mb-3 min-h-0 divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]">
        {rows.map((id) => {
          const i = ticked.indexOf(id);
          const on = i !== -1;
          return (
            <ClaudeAccountPoolRow
              key={id}
              label={nameOf(id)}
              account={pool.accounts.find((a) => a.id === id)}
              needsAllowing={needsAllowing(pool, id)}
              place={on ? i : null}
              last={i === ticked.length - 1}
              full={ticked.length >= max ? `Up to ${max} accounts. Untick one first` : undefined}
              current={current === id}
              usage={on ? usageOf(id) : null}
              onToggle={(next) => toggle(id, next)}
              onMove={(delta) => move(i, delta)}
              onAllow={() => allow(id)}
              onSignIn={canSignIn(id) ? () => setSigningIn({ id, label: nameOf(id) }) : undefined}
            />
          );
        })}
      </div>
      {!pool.enabled && (
        <p className="text-[11.5px] text-[var(--text-muted)]">
          Switching is off, so new sessions use the first ticked account.{" "}
          <button
            type="button"
            className="text-[var(--text-secondary)] underline-offset-2 hover:underline"
            onClick={() => {
              close();
              openClaudeAccountSettings(slug);
            }}
          >
            Turn it on in Settings
          </button>
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={close}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={ticked.length === 0}
          onClick={() => void save()}
          className="rounded-md bg-[var(--text-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          Save
        </button>
      </div>
      {signingIn && <ClaudeAccountSignIn source={source} account={signingIn} onClose={() => setSigningIn(null)} />}
    </Modal>
  );
}
