import { useCallback, useEffect, useRef, useState } from "react";
import { SupportFix, SupportGithubAccount, SupportGithubStatus, SupportPull } from "../../bridge/commands";
import type { AgentState } from "../agentStatus";
import { feedbackTitle } from "../components/feedbackDraft";
import { useEventListener } from "../hooks/useEventListener";
import type { PullsProblem } from "../pulls";
import { useSupportChat, type SupportPull as Pull } from "./supportChatStore";

type GithubProblem = Extract<PullsProblem, "noCli" | "signedOut">;

/** A fix the chat made that can't become a pull request from this computer yet. */
export interface StuckFix {
  github: GithubProblem;
  title: string;
  patch: string;
}

/** GitHub became ready while a fix waited on it; the agent doesn't know yet. */
export interface GithubReady {
  login: string | null;
}

const githubProblem = (): Promise<GithubProblem | null> => SupportGithubStatus().catch(() => null);

async function findPull(id: string) {
  const pull: Pull | null = await SupportPull(id).catch(() => null);
  if (pull) useSupportChat.getState().update(id, { pull });
}

// Watches for a fix that has nowhere to go: the chat changed lpm's source but
// GitHub's CLI isn't here or isn't signed in. Looked at when the chat shows and
// whenever a turn of the agent's has ended since, never on a timer, and GitHub
// is asked first, so a computer that can open the pull request spends no git
// work on it. While a fix is stuck, coming back to the window asks GitHub
// again: installing the CLI or signing in happens in another app. Once it's
// ready for a fix that waited on it, `ready` says so, with the account, until
// the agent works again: it was told it couldn't open the pull request. And
// once GitHub is ready, the pull request the agent opened is looked for there
// until it's found, which ends the watch: GitHub took the fix.
export function useSupportHandoff(chat: { id: string; report: string }, state: AgentState | null, shown: boolean) {
  const { id, report } = chat;
  const [fix, setFix] = useState<StuckFix | null>(null);
  const [ready, setReady] = useState<GithubReady | null>(null);
  const stuck = useRef<StuckFix | null>(null);
  const run = useRef(0);
  const worked = useRef(true);

  // GitHub answered with no problem: a fix that waited on it can go now.
  const settle = useCallback(async (mine: number) => {
    const waited = !!stuck.current;
    setFix(null);
    if (!waited) return;
    const login: string | null = await SupportGithubAccount().catch(() => null);
    if (mine === run.current) setReady({ login });
  }, []);

  const check = useCallback(async () => {
    if (useSupportChat.getState().chat?.pull) return;
    const mine = ++run.current;
    const github = await githubProblem();
    if (!github) {
      void findPull(id);
      return settle(mine);
    }
    const found: { title: string; patch: string } | null = await SupportFix(id).catch(() => null);
    if (mine !== run.current) return;
    setFix(found?.patch ? { github, title: found.title || feedbackTitle(report), patch: found.patch } : null);
  }, [id, report, settle]);

  const recheckGithub = useCallback(async () => {
    const mine = ++run.current;
    const github = await githubProblem();
    if (mine !== run.current) return;
    if (!github) return settle(mine);
    setFix((was) => (was ? { ...was, github } : null));
  }, [settle]);

  useEffect(() => {
    stuck.current = fix;
  }, [fix]);

  useEffect(() => {
    if (state !== "working") return;
    worked.current = true;
    setReady(null);
  }, [state]);
  const turnOver = state !== "working" && state !== "needs-you";
  useEffect(() => {
    if (!shown || !turnOver || !worked.current) return;
    worked.current = false;
    void check();
  }, [shown, turnOver, check]);

  useEventListener("focus", () => void recheckGithub(), window, !!fix && shown);

  return { fix, ready, recheckGithub, dismissReady: useCallback(() => setReady(null), []) };
}
