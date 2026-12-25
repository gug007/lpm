// What to say of a sign-in an agent stopped waiting for, and "Sign in now",
// which signs the project's browser in for the next time it asks. The old
// request is over: nothing here answers it.
import { SiteSignedIn, SiteSignIn } from "../bridge/commands";
import { toast } from "./notifications/toast";
import type { MissedSignIn } from "./signin";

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
export async function signInNow({ project, site }: MissedSignIn, name: string): Promise<void> {
  const id = toast.loading(`Signing ${name}’s agents in to ${site}`);
  try {
    const { how, note } = await SiteSignIn(project, site);
    if (how === "done") {
      toast.success(`${name}’s agents are signed in to ${site}`, { id });
      return;
    }
    waitForDone(id, project, site, how === "finish", note);
  } catch (err) {
    toast.error(`Couldn’t sign in to ${site}`, { id, description: String(err) });
  }
}

// lpm keeps watch on the open page until it's told how it went, so closing the
// notice counts as giving up.
function waitForDone(
  id: string | number,
  project: string,
  site: string,
  code: boolean,
  note: string,
) {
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
      queueMicrotask(() => void SiteSignedIn(project, site, done).catch(() => undefined)),
  });
}
