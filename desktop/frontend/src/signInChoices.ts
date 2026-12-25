// The choices a saved login is made with, the same wherever one is saved: the
// card after signing in, the Sites page's dialog and Import from Chrome. lpm
// Link shows the same words.
import type { ReactNode } from "react";
import type { SignInCode, SignInRule, SignInShare } from "./signin";

export interface SignInChoice<T extends string> {
  value: T;
  /** The choice in full, as a row that sums the setting up names it. */
  label: string;
  /** Its segment's name. */
  short: string;
  hint?: ReactNode;
}

export function shareChoices(project: string): SignInChoice<SignInShare>[] {
  return [
    { value: "only", label: `Only ${project}`, short: `Only ${project}` },
    {
      value: "pick",
      label: `${project} and other projects I pick`,
      short: `${project} + picked`,
    },
    { value: "all", label: "All projects", short: "All projects" },
  ];
}

/** What saving a login without the authenticator key lpm keeps for it does. */
export const droppedKeyText = (keepsPassword: boolean): string =>
  keepsPassword
    ? "Saving deletes the authenticator key lpm keeps for this login. The site may not show it to you again."
    : "Saving deletes the password and authenticator key lpm keeps for this login. The site may not show the key to you again.";

export const CODE_CHOICES: SignInChoice<SignInCode>[] = [
  {
    value: "none",
    label: "None",
    short: "None",
    hint: "The site asks for no code after the password.",
  },
  {
    value: "key",
    label: "Authenticator key",
    short: "Authenticator key",
    hint: "lpm makes the 6-digit codes from the site’s setup key.",
  },
  {
    value: "ask",
    label: "Ask me for the code",
    short: "Ask me",
    hint: "You type it here or on your phone. lpm keeps it nowhere.",
  },
];

/** When lpm may fill it, Touch ID only where this computer has it. */
export function ruleChoices(
  touchId: boolean,
): SignInChoice<Exclude<SignInRule, "self">>[] {
  return [
    {
      value: "ask",
      label: "Ask me each time",
      short: "Ask me",
      hint: "Allow or Deny, here or on your phone.",
    },
    ...(touchId
      ? [
          {
            value: "touchId" as const,
            label: "Ask with Touch ID",
            short: "Touch ID",
            hint: "Touch ID or your Mac password here, Face ID on your phone.",
          },
        ]
      : []),
    {
      value: "always",
      label: "Always, without asking",
      short: "Always",
      hint: "lpm signs agents in and tells you it did.",
    },
  ];
}

export const SELF_CHOICE: SignInChoice<SignInRule> = {
  value: "self",
  label: "Don’t fill it: I always sign in myself",
  short: "I sign in",
  hint: "lpm keeps no password for it: you sign in yourself each time.",
};

/** Who may use the login, in a few words. */
export function shareSummary(
  share: SignInShare,
  project: string,
  picked: string[],
): string {
  if (share === "all") return "All projects";
  if (share === "only") return `Only ${project}`;
  if (picked.length === 0) return `${project} and projects you pick`;
  return [project, ...picked].join(", ");
}

/** What a save sends for the choices made: no code without a fill, and a key
 * only for "key". */
export function chosenFields(c: {
  share: SignInShare;
  picked: string[];
  code: SignInCode;
  key: string;
  rule: SignInRule;
}) {
  const fills = c.rule !== "self";
  return {
    share: c.share,
    projects: c.share === "pick" ? c.picked : [],
    code: fills ? c.code : ("none" as const),
    key: fills && c.code === "key" ? c.key.trim() : "",
    rule: c.rule,
  };
}
