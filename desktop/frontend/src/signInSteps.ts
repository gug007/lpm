import type { SignInRequest } from "./signin";
import { signInPrimary } from "./signInHint";

export interface SignInTrack {
  labels: string[];
  /** The step the request is on now. */
  at: number;
}

/** The way from an agent's ask to signed in, as the request card's track draws
 * it: lpm typing a saved login in, or the person signing in themselves, with
 * the code or approval the site asks for on the way. None when nobody can sign
 * the agent in from here. lpm Link's sheet draws the same steps. */
export function signInSteps(request: SignInRequest): SignInTrack | null {
  const { stage, login } = request;
  const primary = signInPrimary(request);
  const fills =
    stage === "filling" ||
    stage === "code" ||
    stage === "approving" ||
    primary === "allow" ||
    primary === "password";
  if (stage === "asking" && !fills && request.machine && !request.signInThere) {
    return null;
  }
  const extra =
    stage === "code"
      ? "Code"
      : stage === "approving"
        ? "Approve"
        : fills && login?.code === "ask"
          ? "Code"
          : "";
  return {
    labels: [
      "Asked",
      fills ? "lpm types it in" : "You sign in",
      ...(extra ? [extra] : []),
      "Signed in",
    ],
    at: stage === "asking" ? 0 : stage === "code" || stage === "approving" ? 2 : 1,
  };
}
