import { Faq as FaqSection, type FaqItem } from "@/components/vs/faq";
import { pcShortcut } from "@/lib/shortcuts";

const PC_VIEW = pcShortcut("⌘⇧Y");

const FAQS: FaqItem[] = [
  {
    question: "Claude Code terminal vs desktop app: which should I use?",
    answer:
      "If the terminal is where you like to work, stay there. lpm's chat view is a view of the claude you run in the terminal, so you get an app-like read of the session without moving to a separate app, and the terminal is one click away.",
  },
  {
    question: "Codex app vs CLI: can I keep the CLI and get a nicer UI?",
    answer:
      "Yes. Run codex in an lpm tab and press Chat. Its commands, edits and replies read the same way Claude Code's do, and the CLI keeps running underneath.",
  },
  {
    question: "GUI or terminal: do I have to pick one?",
    answer:
      `No. In lpm the terminal tab and the chat view are two views of one session. Read in the chat, drop to the terminal when you want the raw output, and switch back with ⌘⇧Y on macOS or ${PC_VIEW} on Linux and Windows.`,
  },
  {
    question: "Does it help with scrolling and copy-paste in Claude Code?",
    answer:
      "Yes. The chat view is drawn by lpm, not by the terminal, so it scrolls like a page and you select text like a page. Copy under each reply takes the whole answer without the terminal's line breaks. The terminal tab is still there, unchanged.",
  },
  {
    question: "Does lpm run its own copy of the agent?",
    answer:
      "No. The tab runs the claude or codex CLI you installed, signed in the way it already is, and lpm draws the chat from the transcript that CLI writes. Your hooks, skills, MCP servers and slash commands work as they always do.",
  },
  {
    question: "Do I need an API key?",
    answer: "No. The CLI uses whatever login it already has, including a Claude or ChatGPT plan.",
  },
  {
    question: "Which agents get the chat view?",
    answer:
      "Claude Code, Codex and OpenCode 2. Gemini CLI, Cursor CLI and any other agent still run in lpm terminal tabs, without the chat view.",
  },
  {
    question: "Can I read the chat on my phone?",
    answer:
      "Yes. lpm Link for iPhone, iPad and Android has the same switch, so you can read a turn and send the next prompt away from your desk.",
  },
  {
    question: "Does it work on Linux and Windows?",
    answer:
      `Yes. lpm runs on macOS, Linux and Windows, and the chat view works the same on each. The shortcut there is ${PC_VIEW}.`,
  },
];

export default function Faq() {
  return <FaqSection title="Terminal or app: what people ask" items={FAQS} />;
}
