// `lpm signin` as the desktop sees it (src-tauri/src/signin): an agent found a
// site signed out and waits while lpm signs it back in with a saved login, or
// the person does it themselves.
import { isMac } from "./platform";

export const SIGNIN_REQUEST_EVENT = "signin-request";
export const SIGNIN_OFFER_EVENT = "signin-offer";
export const SIGNIN_MISSED_EVENT = "signin-missed";

// "allow" types the saved login in, "password" saves a new password for it
// first, "self" opens the site for the person, "never" denies it for good, and
// "code" sends the code the site asks for; "cancel" stops lpm typing, or
// waiting for a code or an approval; "show" brings the site they sign in on to
// the front, and "done" or "cancel" ends their signing in.
export type SignInDecision =
  | "deny"
  | "never"
  | "self"
  | "allow"
  | "password"
  | "code"
  | "show"
  | "done"
  | "cancel";

export interface SignInAnswerOptions {
  always?: boolean;
  code?: string;
  /** The account picked, when the project has more than one for the site. */
  login?: string;
  password?: string;
}

// "self" is "Don't fill it: I always sign in myself".
export type SignInRule = "ask" | "touchId" | "always" | "self";

// A second step: none, an authenticator key lpm keeps, or a code the person
// types each time.
export type SignInCode = "none" | "key" | "ask";

export interface SignInLogin {
  id: string;
  username: string;
  rule: SignInRule;
  code: SignInCode;
  shared: boolean;
  /** The project that shares it, when that's another one. */
  owner: string;
  /** Unix seconds: when lpm last signed an agent in here with it. */
  lastUsed: number;
  canFill: boolean;
  /** The site refused its password, and the card can save a new one. */
  wrongPassword: boolean;
  sensitive: boolean;
  /** The paired Mac that keeps it, when not this computer. */
  keptOn: string;
  /** The site it signs in through when that isn't the one asked for: the
   * Google or GitHub sign-in behind an app's "Continue with …". */
  via: string;
}

export interface SignInRequest {
  id: string;
  agent: string;
  /** The tab it asks from: empty when lpm couldn't tell, or on another computer. */
  pane: string;
  project: string;
  site: string;
  url: string;
  /** The page it asks to open, for the card: no scheme, and "…" for a value
   * that looks like a secret. */
  address: string;
  reason: string;
  browser: "lpm" | "my-chrome";
  /** "approving" while the site waits for the person to approve the sign-in:
   * a prompt on their phone, a security key. */
  stage: "asking" | "filling" | "code" | "approving" | "signingIn";
  login: SignInLogin | null;
  /** Every login the project may use for the site, when it has more than one:
   * its own first, then the ones shared with it. */
  accounts: SignInLogin[];
  note: string;
  /** How many codes the site has refused. */
  refusedCodes: number;
  /** While filling: Cancel still stops it. */
  canCancel: boolean;
  /** The site turned the agent browser away: the person's own Chrome is the way in. */
  turnedAway: boolean;
  /** "never" is an answer it takes: not on a paired computer with an older lpm. */
  canNever: boolean;
  /** The paired computer whose agent asks: a server this Mac signs in from
   * afar, or a Mac it drives. Empty for this computer. */
  machine: string;
  /** The person can sign in themselves on `machine` (a Mac), though not from here. */
  signInThere: boolean;
}

// An agent's request nobody answered in time.
export interface MissedSignIn {
  id: string;
  agent: string;
  /** The tab that asked, empty when lpm couldn't tell. */
  pane: string;
  project: string;
  site: string;
  /** What it waited for. */
  stage: "asking" | "code" | "signingIn";
  minutes: number;
  /** Unix seconds: when it stopped waiting. */
  at: number;
  /** The paired computer whose agent asked. Empty for this computer. */
  machine: string;
  /** The project's browser can be signed in from here: not a server's. */
  signIn: boolean;
}

// Where saved logins are kept.
export const THIS_COMPUTER = isMac ? "this Mac" : "this computer";

// "Save this login for agents", after the person signed in themselves.
export interface SignInOffer {
  id: string;
  project: string;
  agent: string;
  site: string;
  asked: string;
  username: string;
  update: boolean;
  rule: SignInRule;
  /** What an update starts on: the saved login's sharing and code. */
  share: SignInShare;
  sharedWith: string[];
  code: SignInCode;
  /** lpm keeps an authenticator key for it, used again unless a new one is pasted. */
  hasKey: boolean;
  sensitive: boolean;
  touchId: boolean;
  projects: string[];
}

export type SignInShare = "only" | "pick" | "all";

export interface SignInSave {
  username: string;
  share: SignInShare;
  projects: string[];
  code: SignInCode;
  key: string;
  rule: SignInRule;
}
