import type { SignInRequest } from "./signin";

/** What the card's main button does: Done, Allow, Save and try again, Use My
 * Chrome, or opening the site for the person. "none" when only Deny is left. */
export type SignInPrimary = "done" | "allow" | "password" | "myChrome" | "self" | "none";

/** `request` with the account picked on the card as its login. */
export function signInPrimary(request: SignInRequest): SignInPrimary {
  const { stage, login, machine, turnedAway } = request;
  if (stage === "signingIn") return "done";
  if (stage !== "asking") return "none";
  if (turnedAway) return "myChrome";
  if (login?.wrongPassword) return "password";
  if (login?.canFill && login.rule !== "self") return "allow";
  return machine ? "none" : "self";
}

/** The line beside the buttons, in the order lpm Link's card words it. */
export function signInHint(request: SignInRequest, primary: SignInPrimary, project: string): string {
  const { machine, signInThere, site } = request;
  const waiter = request.agent || "The agent";
  const where = `${request.browser === "my-chrome" ? "your Chrome" : "the agent browser"}${machine ? ` on ${machine}` : ""}`;
  if (primary === "done") {
    return `Sign in to ${site} in ${where}, then press Done. ${waiter} waits until then.`;
  }
  if (primary === "myChrome") {
    return `In My Chrome, ${project}’s agents act as you, in a window of their own.`;
  }
  const hears = `${waiter} only hears “signed in” or “denied”.`;
  if (primary === "allow" || primary === "password") {
    if (signInThere) return `lpm on ${machine} types the password itself. ${hears}`;
    if (machine) return `lpm sends ${machine} the password to type in, and nothing else. ${hears}`;
    return `lpm types the password itself. ${hears}`;
  }
  if (signInThere) {
    return `To sign in yourself, answer it on ${machine}. ${waiter} only hears the outcome.`;
  }
  if (machine) return `${waiter} hears “denied” until there’s a login to fill.`;
  return `You sign in yourself, in ${where}. ${waiter} only hears whether you did.`;
}
