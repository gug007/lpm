// What to say of a sign-in an agent stopped waiting for, and "Sign in now",
// which signs the project's browser in for the next time it asks. The old
// request is over: nothing here answers it, but its agent can be told that the
// site is signed in now.
import { SiteSignedIn, SiteSignIn } from "../bridge/commands";
import { heldFromTab } from "./conversation/heldFromAgent";
import { ago } from "./mobile/phoneStatus";
import { toast } from "./notifications/toast";
import { revealTerminal } from "./revealTerminal";
import type { MissedSignIn } from "./signin";
import { sendToTerminal, terminalTarget } from "./store/terminalTargets";

export function missedWords(missed: MissedSignIn): { title: string; description: string } {
  const { agent, site, machine, minutes, stage } = missed;
  const on = machine ? ` on ${machine}` : "";
  const after = `after ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  if (stage === "signingIn") {
    return {
      title: `${agent || "An agent"}${on} stopped waiting for your sign-in`,
      description: `You didn’t press Done for ${site}. It gave up ${after}.`,
    };
  }
  return {
    title: `No one answered ${agent || "an agent"}’s sign-in${on}`,
    description:
      stage === "code"
        ? `It stopped waiting for the code from ${site} ${after}.`
        : `It stopped waiting for ${site} ${after}.`,
  };
}

/** Sign in now, for `name`, the project as the sidebar has it. */
export async function signInNow(missed: MissedSignIn, name: string): Promise<void> {
  const { project, site } = missed;
  const id = toast.loading(`Signing ${name}’s agents in to ${site}`);
  try {
    const { how, note } = await SiteSignIn(project, site);
    if (how === "done") {
      signedIn(id, missed, name);
      return;
    }
    waitForDone(id, missed, name, how === "finish", note);
  } catch (err) {
    toast.error(`Couldn’t sign in to ${site}`, { id, description: String(err) });
  }
}

function signedIn(id: string | number, missed: MissedSignIn, name: string) {
  const title = `${name}’s agents are signed in to ${missed.site}`;
  const tab = terminalTarget(missed.pane);
  if (!tab?.agent || tab.ended) {
    toast.success(title, { id });
    return;
  }
  const agent = missed.agent || "The agent";
  toast.success(title, {
    id,
    duration: Infinity,
    description: `${agent} stopped waiting for it${missed.at ? ` ${ago(missed.at * 1000, Date.now())}` : ""}.`,
    action: {
      label: `Tell ${missed.agent || "the agent"} to carry on`,
      onClick: () => void carryOn(missed),
    },
  });
}

/** Opens the tab that asked, and tells its agent the site is signed in. One at
 *  work reads it after its turn. */
async function carryOn({ agent, pane, project, site }: MissedSignIn) {
  await revealTerminal(project, pane);
  if (heldFromTab(project, pane)) return;
  const told = sendToTerminal(project, pane, `${site} is signed in now. Carry on with what you needed it for.`);
  if (!told) toast.error(`${agent || "The agent"} isn’t accepting input right now`);
}

// lpm keeps watch on the open page until it's told how it went, so closing the
// notice counts as giving up.
function waitForDone(
  id: string | number,
  missed: MissedSignIn,
  name: string,
  code: boolean,
  note: string,
) {
  const { project, site } = missed;
  let done = false;
  const next = code
    ? "Finish signing in in the browser (a code, or approving it on your phone), then press Done."
    : "Sign in in the browser, then press Done.";
  toast.info(`Signing in to ${site}`, {
    id,
    duration: Infinity,
    description: note ? `${note.replace(/\.?$/, ".")} ${next}` : next,
    action: { label: "Done", onClick: () => (done = true) },
    cancel: { label: "Cancel", onClick: () => undefined },
    // The button's own click comes right after the close.
    onClose: () =>
      queueMicrotask(() => {
        void SiteSignedIn(project, site, done).catch(() => undefined);
        if (done) signedIn(id, missed, name);
      }),
  });
}
