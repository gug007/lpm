import { Faq as FaqSection, type FaqItem } from "@/components/vs/faq";
import { ONEPASSWORD_CLAUDE_FACTS } from "@/lib/rival-facts";

const FAQS: FaqItem[] = [
  {
    question: "Can Claude Code log in to websites?",
    answer:
      "Yes, with lpm. Claude Code browses in the project's agent browser, a Chrome profile of its own that stays signed in to the sites you signed in to there. When a site has signed it out, Claude runs lpm signin, you allow it on your computer or phone, and lpm types your saved login into the page. Claude never gets the password.",
  },
  {
    question: "Does Claude Code or Codex ever see my password?",
    answer:
      "No. lpm never gives an agent the password: it isn't in the chat, the terminal or anything lpm sends back. lpm signin tells the agent only how far the sign-in got and whether it worked. lpm types the password and the two-factor code into the site in a browser of its own that no agent is connected to, then moves the sign-in to the agent browser, and the agent's tabs have it once they reload.",
  },
  {
    question: "How does Codex sign in to a website?",
    answer:
      "The same way. Codex runs in an lpm terminal, connects its browser tool to the project's agent browser, and runs lpm signin when a site is signed out. The card says Codex is asking, and the Activity list records that Codex signed in.",
  },
  {
    question: "Does it work with two-factor authentication?",
    answer:
      "Yes. Save the site's authenticator setup key and lpm makes the six-digit codes and types them in. For a code sent by text or email, choose Ask me for the code and type it on the card, on your computer or your phone. When the site sends your phone a prompt or asks for a security key, the card tells you and lpm waits while you approve it.",
  },
  {
    question: "Can it use “Sign in with Google” or GitHub?",
    answer:
      "Yes. A login saved for Google, GitHub or Microsoft also signs the agent in to apps that offer Continue with Google, GitHub or Microsoft. lpm presses only the button that names the provider it holds a login for, picks your saved account and signs in on the provider's own page.",
  },
  {
    question: "Does it work with Playwright MCP and Chrome DevTools MCP?",
    answer:
      "Yes. Every lpm terminal has LPM_BROWSER set to the project's agent browser. Start Playwright MCP with --cdp-endpoint \"$LPM_BROWSER\", Chrome DevTools MCP with --browserUrl \"$LPM_BROWSER\", or call chromium.connectOverCDP(process.env.LPM_BROWSER) in your own code. The lpm skill already tells Claude Code and Codex to connect there.",
  },
  {
    question: "Will my agents use my everyday Chrome?",
    answer:
      "Not unless you switch a project to My Chrome. By default each project gets Chrome on a profile of its own under ~/.lpm/browser, so agents see only the sites you signed in to for that project. With My Chrome, agents use your own profile through the lpm extension, in a window and tab group of their own, and can't see your other tabs.",
  },
  {
    question: "Where are my passwords stored?",
    answer:
      "On your computer, encrypted with AES-256-GCM in ~/.lpm/sites, under a key kept in the macOS Keychain, Windows Credential Manager or an owner-only key file on Linux. The key is never synced, and passwords are never sent to your phone.",
  },
  {
    question: "Can I approve sign-ins from my phone?",
    answer:
      "Yes. With lpm Link on iPhone or Android paired, the card shows up on the phone too, with the agent, the site and its reason. Allow or Deny there, type a code the site texted you, or confirm with Face ID or your fingerprint for a login set to Ask with Touch ID.",
  },
  {
    question: "Can I import my passwords from Chrome?",
    answer:
      "Yes. Export the passwords file from Chrome's Password Manager, choose Import from Chrome in Browser & Sign-ins, and tick the logins this project's agents may use. lpm saves only those, and never reads Chrome's own password store. Delete the exported file afterwards: it holds every password in plain text.",
  },
  {
    question: "Does it work for agents on a remote server?",
    answer:
      "Yes, on a Linux server driven from your Mac. The server keeps no saved logins. Its agent's lpm signin shows the card on your Mac and phone, and when you allow it your Mac sends that one login to the server, where lpm signs the project's agent browser in with it and forgets it. Authenticator keys stay on the Mac. SSH projects don't have an agent browser.",
  },
  {
    question: "How do I stop it?",
    answer:
      "Deny a card and the agent is told not to ask again. In Browser & Sign-ins you can remove a login, sign a site out, or clear the agent browser's data. Stop and sign out everywhere closes every agent browser, signs every agent profile out of every site, and puts every Always login back on Ask.",
  },
  {
    question: "Can I use 1Password with Claude Code instead?",
    answer: `1Password for Claude works with ${ONEPASSWORD_CLAUDE_FACTS.worksWith} on ${ONEPASSWORD_CLAUDE_FACTS.platforms}; its setup guide doesn't cover Claude Code in the terminal or Codex. lpm works with both, keeps the logins itself, and runs on macOS, Windows and Linux.`,
  },
  {
    question: "Is it free?",
    answer:
      "Yes. lpm is free and open source under the MIT license, with no account. The agent browser and sign-ins are in beta in lpm 0.7.83 and later, on macOS, Windows and Linux, with Chrome, Chromium, Edge or Brave installed.",
  },
];

export default function Faq() {
  return <FaqSection title="Agents and website logins: common questions" items={FAQS} />;
}
