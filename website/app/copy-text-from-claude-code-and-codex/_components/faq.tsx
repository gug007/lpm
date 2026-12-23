import { Faq as FaqSection, type FaqItem } from "@/components/vs/faq";
import { pcShortcut } from "@/lib/shortcuts";

const PC_VIEW = pcShortcut("⌘⇧Y");

const FAQS: FaqItem[] = [
  {
    question: "How do I copy text from Claude Code without the line breaks?",
    answer:
      "Type /copy instead of selecting on the screen. It takes the answer itself, so each paragraph comes out in one piece. To copy an older reply or part of one, run Claude Code in an lpm tab and press Chat: the session reads as a page there, with Copy under every reply.",
  },
  {
    question: "Why is copy and paste not working in the Claude Code terminal?",
    answer:
      "Usually one of three things. The CLI wrapped its own output, so the line breaks are real characters. The CLI has the mouse, so a drag goes to it instead of to your terminal. Or you're on Linux or Windows, where Ctrl+C stops the agent and the terminal's copy key is Ctrl+Shift+C. None of these apply in lpm's chat view, where you select text the way you do on a web page.",
  },
  {
    question: "Does Claude Code have a copy command?",
    answer:
      "Yes. /copy puts Claude's last reply on the clipboard, and /copy 2 the one before it. When a reply has code blocks, it asks which one you want. lpm adds Copy under every reply in the session and on every command the agent ran.",
  },
  {
    question: "How do I copy text from Codex CLI?",
    answer:
      "Press Ctrl+O to copy the latest finished answer. /copy lets you pick the whole answer, a code block or a quote from it. For anything earlier, or a command Codex ran, use an lpm tab and press Chat: every reply, code block and step has its own Copy.",
  },
  {
    question: "Can I copy a reply as Markdown?",
    answer:
      "Yes. Open ⋯ under the reply, or right-click it, and choose Copy as Markdown. You get the reply as the agent wrote it, with headings, lists and code fences, ready for a doc, an issue or a pull request. Copy gives plain text.",
  },
  {
    question: "How do I copy just one code block or command?",
    answer:
      "Every code block in the chat has Copy at its top right, and a shell block also has Run in terminal, which types the command at a prompt for you to run. For a command the agent ran itself, right-click its step and choose Copy command.",
  },
  {
    question: "Do I have to give up the terminal?",
    answer: `No. The chat view is a second view of the same session, not a different app. The terminal tab is still there, and ⌘⇧Y on macOS or ${PC_VIEW} on Linux and Windows flips between the two.`,
  },
  {
    question: "Does it change how Claude Code or Codex run?",
    answer:
      "No. The tab runs the claude or codex you installed, signed in the way it already is, with your hooks, skills, MCP servers and slash commands. lpm reads the transcript the CLI writes and draws the chat from it.",
  },
  {
    question: "Does it work on Linux and Windows?",
    answer: "Yes. lpm runs on macOS, Linux and Windows, and copying from the chat view works the same on each.",
  },
  {
    question: "Can I copy from my phone?",
    answer:
      "Yes. lpm Link for iPhone, iPad and Android shows the same chat, with Copy and Copy as Markdown on each reply.",
  },
  {
    question: "Is lpm free?",
    answer: "Yes. lpm is free and open source under the MIT license, with no paid tier and no API key needed.",
  },
];

export default function Faq() {
  return <FaqSection title="Copying from Claude Code and Codex: what people ask" items={FAQS} />;
}
