import { Faq as FaqSection, type FaqItem } from "@/components/vs/faq";

const FAQS: FaqItem[] = [
  {
    question: "Can I use Claude Code on Apple Watch?",
    answer:
      "Yes, with lpm. Claude Code keeps running on your computer in an lpm tab, and lpm Link's Apple Watch app lists every prompt and question waiting on you. Allow or Deny a permission prompt, pick one of Claude's choices, tell it what to do instead, reply when a turn finishes, or start new work by voice.",
  },
  {
    question: "Does it work with Codex too?",
    answer:
      "Yes. Codex's approval prompts and finished turns show up on the Watch the same way as Claude Code's, with Allow, Deny, Tell Codex and Reply, and Talk can start Codex on a task. Questions from your scheduled lpm automations appear there as well.",
  },
  {
    question: "How do I get Claude Code notifications on my Apple Watch?",
    answer:
      "Pair lpm Link on your iPhone with lpm on your computer. lpm Link sends a push when an agent is waiting on you, finishes or hits an error, and while your iPhone is locked your Watch shows it like any iPhone notification, with the same answer buttons. Open lpm on the Watch to see every agent that's waiting and answer from the list.",
  },
  {
    question: "Can I approve a permission prompt from my Watch?",
    answer:
      "Yes. The Watch shows the command the agent wants to run in full, then Deny and Allow side by side. To steer the agent instead, choose Tell Claude or Tell Codex and say what to do. Answers need your Watch unlocked on your wrist.",
  },
  {
    question: "Can I start a new agent from my Apple Watch?",
    answer:
      "Yes. Tap the mic in lpm on your Watch and say it, like \"start Claude Code on fixing the login bug in storefront\" or \"restart storefront\". lpm shows the plan step by step and runs nothing until you tap Approve. If it needs to know which project, you pick it on the Watch.",
  },
  {
    question: "How is this different from Claude Code's Remote Control?",
    answer:
      "Claude Code's own Remote Control keeps a Claude Code session moving from the Claude app. lpm works with the real terminals running on your computer, so Claude Code and Codex answer the same way, automations can ask you questions too, and Talk can start new work or restart a project. They work fine side by side.",
  },
  {
    question: "Does my Apple Watch need my iPhone nearby?",
    answer:
      "Yes. The Watch reaches your computer through lpm Link on your iPhone. Out of reach, the Watch keeps the last list and says how old it is, and the complication dims until it's fresh again.",
  },
  {
    question: "Which Apple Watch do I need?",
    answer:
      "Any Apple Watch on watchOS 10 or later, paired with an iPhone running lpm Link. lpm itself runs on your Mac, Windows PC or Linux PC, or on a Linux server set up as an lpm host.",
  },
  {
    question: "Is there a Wear OS app?",
    answer:
      "Yes. lpm Link on Google Play has a watch app too. It lists every agent and automation waiting on you, and you allow, deny or answer by voice or with a tap. Keep your Android phone with lpm Link nearby, and set a screen lock on the watch, which it needs before it can answer.",
  },
  {
    question: "Does my code go through the cloud?",
    answer:
      "No. The Watch talks only to lpm Link on your iPhone, and your iPhone connects straight to your computer, with no server in the middle. The one thing that leaves your network is the push notification, sealed with a key only your phone and your computer hold.",
  },
  {
    question: "Is it free?",
    answer:
      "Yes. The Watch app comes free with lpm Link, and lpm is free and open source under the MIT license, with no account and no API key.",
  },
];

export default function Faq() {
  return <FaqSection title="Claude Code and Codex on Apple Watch: what people ask" items={FAQS} />;
}
