import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

// Claude is sent to a Linear issue, finds Linear signed out and runs `lpm
// signin`; the card is allowed, and Browser & sign-ins shows who signed in.
export const SIGNIN_DEMO: PageDemo = {
  heading: "Send Claude Code to a site it's signed out of, then allow the sign-in",
  blurb: "This is lpm itself, running in your browser. Click a step to run it, or anything in the window.",
  lesson: "claude-code-website-login",
  tour: defineTour(
    [
      "agent",
      {
        id: "prompt",
        text: "Read ACME-142 on Linear and fix the checkout bug",
        title: "Ask for something behind a login",
        body: "Ask Claude Code for work that needs a website. It opens the issue in the project's agent browser and finds Linear signed out.",
      },
      {
        id: "signin",
        site: "linear.app",
        hint: {
          short: "Signed in, password unseen",
          long: "lpm typed the login in. Claude only heard “signed in” and carries on.",
        },
      },
      "sites",
    ],
    {
      hint: {
        short: "Open Claude Code to begin",
        long: "saas-app is open. Ask Claude Code for something on Linear, then allow its sign-in.",
      },
      done: "That's the whole loop: Claude got in, and the password never reached it.",
    },
  ),
};
