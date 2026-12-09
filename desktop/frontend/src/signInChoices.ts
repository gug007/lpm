// The choices a saved login is made with, the same wherever one is saved: the
// card after signing in, the Sites page's dialog and Import from Chrome. lpm
// Link shows the same words.
import type { SignInChoice } from "./components/SignInChoiceList";
import type { SignInCode, SignInRule, SignInShare } from "./signin";

export function shareChoices(project: string): SignInChoice<SignInShare>[] {
  return [
    { value: "only", label: `Only ${project}` },
    { value: "pick", label: `${project} and other projects I pick` },
    { value: "all", label: "All projects" },
  ];
}

export const CODE_CHOICES: SignInChoice<SignInCode>[] = [
  { value: "none", label: "None" },
  {
    value: "key",
    label: "Authenticator key",
    hint: "lpm makes the 6-digit codes from the site’s setup key.",
  },
  {
    value: "ask",
    label: "Ask me for the code",
    hint: "You type it here or on your phone. lpm keeps it nowhere.",
  },
];

/** When lpm may fill it, Touch ID only where this computer has it. */
export function ruleChoices(
  touchId: boolean,
  suggestTouchId = false,
): SignInChoice<Exclude<SignInRule, "self">>[] {
  return [
    {
      value: "ask",
      label: "Ask me each time",
      hint: "Allow or Deny, here or on your phone.",
    },
    ...(touchId
      ? [
          {
            value: "touchId" as const,
            label: "Ask with Touch ID",
            hint: "Touch ID or your Mac password here, Face ID on your phone.",
            badge: suggestTouchId ? "Suggested" : undefined,
          },
        ]
      : []),
    {
      value: "always",
      label: "Always, without asking",
      hint: "lpm signs agents in and tells you it did.",
    },
  ];
}

export const SELF_CHOICE: SignInChoice<SignInRule> = {
  value: "self",
  label: "Don’t fill it: I always sign in myself",
  hint: "lpm keeps no password for it.",
};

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
