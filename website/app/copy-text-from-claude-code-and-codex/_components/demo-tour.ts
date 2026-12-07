import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

export const COPY_DEMO: PageDemo = {
  heading: "Send Claude Code a prompt, press Chat, then Copy",
  blurb: "This is lpm itself, running in your browser. Click a step to run it, or anything in the window.",
  lesson: "chat-mode",
  tour: defineTour(
    [
      "agent",
      {
        id: "prompt",
        body: "Ask for the change in the composer. The reply streams back in the terminal, wrapped to the window.",
      },
      {
        id: "chat",
        body: "Press Chat at the right of the tab bar. Copy sits under the reply, and every code block has its own.",
        hint: {
          short: "Now press Copy under the reply",
          long: "Same session, now a chat. Press Copy under the reply, or select any words.",
        },
      },
    ],
    {
      hint: {
        short: "Open Claude Code to begin",
        long: "saas-app is open. Start Claude Code, send a prompt, then press Chat and Copy.",
      },
    },
  ),
};
