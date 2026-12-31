import { askSignIn, type SignInOutcome } from "../commands/signin";
import { host } from "../commands/sites";
import type { AgentKind, AgentStep, ReplyContext } from "../seed/types";
import type { AgentLaunch } from "./api";
import { BRAND, warm } from "./brand";
import type { Reply } from "./script";

// An agent sent to a site its browser is signed out of: it runs `lpm signin`
// and waits on the card, then reads the page once lpm has signed it in.
export const SIGN_IN_ASK = /\b(linear|sentry|log ?in|sign ?in|website)\b/;

type ToolStep = Extract<AgentStep, { kind: "tool" }>;
export type SignInStep = ToolStep & Required<Pick<ToolStep, "signin">>;

const ISSUE = "https://linear.app/acme/issue/ACME-142";
const REASON = "Read the checkout bug in ACME-142";
const NAVIGATE = "playwright - Navigate to a URL (MCP)";

export function signInReply(agent: AgentKind): Reply {
  return {
    intent: "fix",
    steps: [
      { kind: "thinking" },
      { kind: "tool", label: NAVIGATE, arg: `url: "${ISSUE}"`, result: "Page Title: Log in to Linear" },
      {
        kind: "text",
        text: warm(agent)
          ? "Linear signed this browser out. I'll ask lpm to sign it back in: lpm types the password itself, so I never see it."
          : "Linear is signed out. Asking lpm to sign in.",
      },
      {
        kind: "tool",
        label: "Bash",
        arg: `lpm signin ${ISSUE} --reason "${REASON}"`,
        result: "",
        signin: { url: ISSUE, reason: REASON },
      },
    ],
  };
}

export const isSignInStep = (step: AgentStep): step is SignInStep => step.kind === "tool" && !!step.signin;

function afterSignIn(step: SignInStep, outcome: SignInOutcome, ctx: ReplyContext): AgentStep[] {
  const site = host(step.signin.url);
  const ran = (result: string): AgentStep => ({ kind: "tool", label: step.label, arg: step.arg, result });
  if (outcome === "denied") {
    return [
      ran(`Error: the user didn't sign in to ${site}. Don't ask again: tell them what you needed it for`),
      {
        kind: "text",
        text: `You turned down the sign-in to ${site}, so I can't read ACME-142. Paste the issue here and I'll pick it up from there.`,
      },
    ];
  }
  if (outcome === "timeout") {
    return [
      ran(`Error: nobody answered the sign-in for ${site} in time`),
      {
        kind: "text",
        text: `Nobody answered the sign-in to ${site}, so I haven't read ACME-142 yet. Tell me when you're around and I'll ask again.`,
      },
    ];
  }
  return [
    ran(`Signed in to ${site}. Reload the page and carry on.`),
    { kind: "tool", label: NAVIGATE, arg: `url: "${step.signin.url}"`, result: "Page Title: ACME-142 · Checkout fails on saved cards" },
    { kind: "tool", label: "Read", arg: ctx.focusFile, result: ctx.focusLines },
    {
      kind: "text",
      text: `Signed in and read ACME-142: checkout fails when the saved card has expired. The fix belongs in \`${ctx.focusFile}\`. Want me to make it?`,
    },
  ];
}

/** Holds a turn on its `lpm signin` until the person answers, then hands back
 * the steps that follow. The function it returns withdraws the request. */
export function holdForSignIn(
  step: SignInStep,
  { project, kind, tab = "" }: Pick<AgentLaunch, "project" | "kind" | "tab">,
  ctx: ReplyContext,
  carryOn: (steps: AgentStep[]) => void,
): () => void {
  const { outcome, cancel } = askSignIn(project, BRAND[kind].short, tab, step.signin.url, step.signin.reason);
  void outcome.then((result) => carryOn(afterSignIn(step, result, ctx)));
  return cancel;
}
