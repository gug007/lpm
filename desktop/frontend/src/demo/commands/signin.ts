import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { wait } from "../wait";
import { SIGNIN_REQUEST_EVENT, type SignInRequest } from "../../signin";
import { host, recordSignIn, siteLogin, siteSignedIn } from "./sites";

// An agent's `lpm signin` in the demo: the card the app floats over the window,
// and Allow typing the sample project's saved login in. The agent's turn waits
// on the outcome, as the real CLI waits.
export type SignInOutcome = "signed_in" | "denied";

interface Pending {
  request: SignInRequest;
  settle: (outcome: SignInOutcome) => void;
}

const FILL_MS = 1800;
const pending: Pending[] = [];
let nextId = 1;

const changed = () => emitEvent(SIGNIN_REQUEST_EVENT, {});

function take(entry: Pending): boolean {
  const at = pending.indexOf(entry);
  if (at === -1) return false;
  pending.splice(at, 1);
  changed();
  return true;
}

function end(entry: Pending, outcome: SignInOutcome, how: string, always = false) {
  if (!take(entry)) return;
  recordSignIn(entry.request, outcome, how, always);
  entry.settle(outcome);
}

/** Asks the person to let `agent` in to the site at `url`; `cancel` withdraws
 * the card, as an interrupted turn does. */
export function askSignIn(project: string, agent: string, url: string, reason: string) {
  const site = host(url);
  let cancel = () => {};
  const outcome = new Promise<SignInOutcome>((settle) => {
    if (siteSignedIn(project, site)) return settle("signed_in");
    const entry: Pending = {
      settle,
      request: {
        id: `demo-signin-${nextId++}`,
        agent,
        project,
        site,
        url,
        reason,
        browser: "lpm",
        stage: "asking",
        login: siteLogin(project, site),
        note: "",
        machine: "",
        signInThere: false,
      },
    };
    pending.push(entry);
    changed();
    cancel = () => void take(entry);
  });
  return { outcome, cancel };
}

export const signinCommands: CommandMap = {
  signin_requests: (): SignInRequest[] => pending.map((p) => structuredClone(p.request)),
  signin_answer: async ({ id, decision, always }) => {
    const entry = pending.find((p) => p.request.id === id);
    if (!entry) return;
    if (decision === "deny" || decision === "cancel") return end(entry, "denied", "mac");
    if (decision === "done") return end(entry, "signed_in", "self");
    if (decision === "self") {
      entry.request.stage = "signingIn";
      return changed();
    }
    if (decision !== "allow") return;
    entry.request.stage = "filling";
    changed();
    await wait(FILL_MS);
    end(entry, "signed_in", "mac", !!always);
  },
};
