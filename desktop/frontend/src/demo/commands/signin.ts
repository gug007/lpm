import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { wait } from "../wait";
import {
  SIGNIN_MISSED_EVENT,
  SIGNIN_REQUEST_EVENT,
  type MissedSignIn,
  type SignInRequest,
} from "../../signin";
import { host, recordSignIn, setSiteNever, siteLogins, siteNever, siteSignedIn } from "./sites";

// An agent's `lpm signin` in the demo: the card the app floats over the window,
// and Allow typing the sample project's saved login in. The agent's turn waits
// on the outcome, as the real CLI waits.
export type SignInOutcome = "signed_in" | "denied" | "timeout";

interface Pending {
  request: SignInRequest;
  settle: (outcome: SignInOutcome) => void;
}

const FILL_MS = 1800;
const WAIT_MINUTES = 5;
const TRIES = 3;
const pending: Pending[] = [];
let missed: MissedSignIn[] = [];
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

function missedChanged(next: MissedSignIn[]) {
  if (next.length === missed.length) return;
  missed = next;
  emitEvent(SIGNIN_MISSED_EVENT, {});
}

// Nobody answered the card, or typed the code, in time.
function giveUp(entry: Pending) {
  const { id, agent, pane, project, site, stage } = entry.request;
  if ((stage !== "asking" && stage !== "code") || !pending.includes(entry)) return;
  end(entry, "timeout", "");
  missedChanged([
    ...missed.filter((m) => m.project !== project || m.site !== site),
    {
      id,
      agent,
      pane,
      project,
      site,
      stage,
      minutes: WAIT_MINUTES,
      at: Math.floor(Date.now() / 1000),
      machine: "",
      signIn: true,
    },
  ]);
}

// Types the login or a code in, unless they cancel first. A site takes any six
// digits for a code here, and refuses the rest.
async function fill(entry: Pending, always: boolean, code?: string) {
  const { request } = entry;
  Object.assign(request, { stage: "filling", canCancel: true, note: "" });
  changed();
  await wait(FILL_MS);
  if (!pending.includes(entry)) return;
  if (request.login?.code !== "ask" || /^\d{6}$/.test(code ?? "")) {
    return end(entry, "signed_in", "mac", always);
  }
  const refused = code === undefined ? 0 : request.refusedCodes + 1;
  Object.assign(request, { stage: "code", canCancel: false, refusedCodes: refused });
  if (refused === TRIES) {
    request.stage = "asking";
    request.login = { ...request.login, canFill: false };
    request.note = `lpm couldn't sign in by itself: ${request.site} refused three codes.`;
  } else if (refused > 0) {
    request.note = `${request.site} didn’t take that code. Type the newest one to try again.`;
  }
  changed();
}

// The page as the real card shows it (signin/address.rs), less the parts a
// sample address never has.
const pageOf = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

// The account picked on the card, which the login goes on with.
function pick(request: SignInRequest, id: unknown) {
  request.login = request.accounts.find((a) => a.id === id) ?? request.login;
}

/** Asks the person to let `agent` in the tab `pane` in to the site at `url`;
 * `cancel` withdraws the card, as an interrupted turn does. */
export function askSignIn(project: string, agent: string, pane: string, url: string, reason: string) {
  const site = host(url);
  let cancel = () => {};
  const outcome = new Promise<SignInOutcome>((settle) => {
    if (siteNever(project, site)) return settle("denied");
    if (siteSignedIn(project, site)) return settle("signed_in");
    const accounts = siteLogins(project, site);
    const entry: Pending = {
      settle,
      request: {
        id: `demo-signin-${nextId++}`,
        agent,
        pane,
        project,
        site,
        url,
        address: pageOf(url),
        reason,
        browser: "lpm",
        stage: "asking",
        login: accounts.reduce<SignInRequest["login"]>(
          (last, a) => (last && last.lastUsed >= a.lastUsed ? last : a),
          null,
        ),
        accounts: accounts.length > 1 ? accounts : [],
        note: "",
        refusedCodes: 0,
        canCancel: false,
        turnedAway: false,
        canNever: true,
        machine: "",
        signInThere: false,
      },
    };
    pending.push(entry);
    changed();
    const patience = setTimeout(() => giveUp(entry), WAIT_MINUTES * 60_000);
    cancel = () => {
      clearTimeout(patience);
      take(entry);
    };
  });
  return { outcome, cancel };
}

export const signinCommands: CommandMap = {
  signin_requests: (): SignInRequest[] => pending.map((p) => structuredClone(p.request)),
  signin_answer: ({ id, decision, always, code, login }) => {
    const entry = pending.find((p) => p.request.id === id);
    if (!entry) return;
    if (decision === "deny" || decision === "cancel") return end(entry, "denied", "mac");
    if (decision === "never") {
      end(entry, "denied", "mac");
      return setSiteNever(entry.request.project, entry.request.site, true);
    }
    if (decision === "done") return end(entry, "signed_in", "self");
    if (decision === "self") {
      Object.assign(entry.request, { stage: "signingIn", note: "" });
      return changed();
    }
    if (decision === "allow" || decision === "password") {
      pick(entry.request, login);
      void fill(entry, !!always);
    }
    if (decision === "code") void fill(entry, false, String(code));
  },
  signin_my_chrome: ({ id }) => {
    const entry = pending.find((p) => p.request.id === id);
    if (!entry) return false;
    Object.assign(entry.request, { browser: "my-chrome", stage: "signingIn", turnedAway: false, note: "" });
    changed();
    return true;
  },
  signin_missed: (): MissedSignIn[] => structuredClone(missed),
  signin_missed_close: ({ id }) => missedChanged(missed.filter((m) => m.id !== id)),
};
