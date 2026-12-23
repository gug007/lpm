import type { PageDemo } from "@/components/home/demo";
import { defineTour } from "@/components/home/tour";

export const T3_CODE_DEMO: PageDemo = {
  heading: "One session, seen as a terminal and as a chat",
  blurb: "Follow the steps, or just press things.",
  lesson: "chat-mode",
  tour: defineTour([
    {
      id: "start",
      title: "Get the app running",
      body: "Both of saas-app's servers start, so the agent has something real to test against.",
    },
    {
      id: "agent",
      title: "Open Claude Code",
      body: "It's the CLI itself, with your settings, skills and hooks.",
    },
    {
      id: "prompt",
      title: "Give it something to do",
      body: "The answer arrives in the terminal, just as it would anywhere else.",
    },
    {
      id: "chat",
      title: "Press Chat",
      body: "Now it reads like a messaging app: short lines for each step, and a Copy button under the answer.",
    },
    {
      id: "review",
      title: "See the changes",
      body: "Every edited file in one place, before you commit any of it.",
    },
  ]),
};
