import { useEffect, useState } from "react";
import { useDebounced } from "../../../hooks/useDebounced";
import { mailAccountNamed } from "../../../jobsMail";
import { peerLacks } from "../../../peer/lacks";
import { machineCommands } from "../../settings/machineCommands";
import type { MailAccount, MailPreview } from "../../settings/mailCommands";

const TYPING_MS = 600;

export interface MailMatchesState {
  // What the last finished search found; null before the first one answers.
  found: MailPreview | null;
  // Another search is on its way, so `found` is for what was typed before.
  checking: boolean;
  problem: string | null;
}

interface Answer {
  asked: string;
  found: MailPreview | null;
  problem: string | null;
}

// What an automation's mail search finds in the last 30 days of the account it
// names, asked of the computer it runs on once typing stops. Null while it can't
// be asked: no account, one that isn't connected, or an older lpm there.
export function useMailMatches(
  slug: string | null,
  search: string,
  account: string,
  accounts: MailAccount[] | null | undefined,
): MailMatchesState | null {
  const name = account.trim();
  const ready = !!accounts?.length && (!name || !!mailAccountNamed(accounts, name));
  const now = JSON.stringify([slug, search.trim(), name]);
  const asked = useDebounced(now, TYPING_MS);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [lacking, setLacking] = useState<string | null>(null);
  const there = slug ?? "";

  useEffect(() => {
    if (!ready) return;
    let current = true;
    const [host, words, named] = JSON.parse(asked) as [string | null, string, string];
    machineCommands(host)
      .mail.preview(words, named)
      .then(
        (found) => current && setAnswer({ asked, found, problem: null }),
        (err) => {
          if (!current) return;
          if (host && peerLacks("mail_search_preview", err)) setLacking(host);
          else setAnswer({ asked, found: null, problem: err instanceof Error ? err.message : String(err) });
        },
      );
    return () => {
      current = false;
    };
  }, [asked, ready]);

  if (!ready || lacking === there) return null;
  return {
    found: answer?.found ?? null,
    checking: answer?.asked !== now,
    problem: answer?.problem ?? null,
  };
}
