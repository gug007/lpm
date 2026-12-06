import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

// Claude Code takes a prompt in its terminal tab, then the same turn is read as
// a chat: the page's whole claim, in the real app.
export const CHAT_DEMO: PageDemo = {
  heading: "Send Claude Code a prompt, then press Chat",
  blurb: "This is lpm itself, running in your browser. Click a step to run it, or anything in the window.",
  lesson: "chat-mode",
  tour: defineTour(
    [
      "agent",
      {
        id: "prompt",
        body: "Ask for the change in the composer. The turn streams back in the terminal, the way the CLI prints it.",
      },
      {
        id: "chat",
        hint: {
          short: "Same session, now a chat",
          long: "The same Claude Code session, now a chat. Press Terminal to flip back.",
        },
      },
    ],
    {
      hint: {
        short: "Open Claude Code to begin",
        long: "saas-app is open. Start Claude Code, send a prompt, then press Chat.",
      },
    },
  ),
};
