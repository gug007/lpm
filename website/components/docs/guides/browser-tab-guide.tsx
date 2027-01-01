import { Callout } from "@/components/config/callout";
import { DocLink } from "@/components/config/doc-link";
import { Section } from "@/components/config/section";
import { InstallStepsList } from "@/components/install-steps-list";
import { P } from "@/components/prose";
import { docsPath } from "@/lib/docs-pages";
import type { InstallStep } from "@/lib/install-steps";
import { SECURITY_PATH, WEBSITE_LOGIN_PATH } from "@/lib/links";
import { CliCommand } from "../cli-command";
import { DocsHeading } from "../docs-heading";
import { GuideLesson } from "../guide-lesson";
import { GuideList } from "../guide-list";
import { GuideMore } from "../guide-more";

const OPEN: InstallStep[] = [
  {
    text: "Click the three dots above the terminal and choose Open browser.",
  },
  {
    text: "Pick one of the project's running services from the list, or type an address or a search in the field at the top.",
  },
];

const PICK: InstallStep[] = [
  {
    text: "Click the pointer button in the Browser tab's toolbar.",
  },
  {
    text: "Click the part of the page you mean, or hold Shift and drag over an area. Esc stops.",
  },
  {
    text: "Its details and a picture land in the agent's message box. Write what should change, and send it.",
  },
];

const SIGN_IN: InstallStep[] = [
  {
    text: "Right-click the project, point to More and choose Browser & Sign-ins.",
  },
  {
    text: "Click Add login and type the site, the username and the password. If the site asks for a code, choose Authenticator key and paste its setup key, or Ask me for the code.",
  },
  {
    text: "Choose when an agent may use it: Ask me each time, Ask with Touch ID on a Mac that has it, or Always. Then click Save login.",
  },
  {
    text: "When an agent finds the site signed out, a card on your computer and your phone says which agent, which site and why. Click Allow, and lpm types the password in.",
  },
];

export function BrowserTabGuide() {
  return (
    <Section
      title="Browser tab and sign-ins"
      description="Open your app beside the agent that is building it, point at what should change, and let agents sign in to websites without ever seeing a password."
    >
      <DocsHeading id="open">Open a page</DocsHeading>
      <InstallStepsList steps={OPEN} />
      <p className={`mt-4 ${P}`}>
        There&rsquo;s a shorter way for a running service: click its port, such
        as :3000, in the service&rsquo;s tab. To open it in your own browser
        instead, hold ⌥, or Alt on Windows, as you click.
      </p>
      <Callout title="On Linux">
        <p>
          Pages open in your default browser, and the tab only keeps the
          address. Picking, page errors and page widths are for macOS and
          Windows.
        </p>
      </Callout>

      <DocsHeading id="pick">Point at what should change</DocsHeading>
      <InstallStepsList steps={PICK} />
      <p className={`mt-4 ${P}`}>
        Nothing is sent until you send it. The project needs an agent or a
        terminal open for the pick to land in.
      </p>

      <DocsHeading id="errors">Hand page errors to an agent</DocsHeading>
      <p className={P}>
        When the page has errors, a red count shows in the toolbar: script
        errors, failed requests and anything the page logs as an error. Click
        it to read them, then pick an agent under Fix with. It starts in a new
        tab with the first five. Click a single error to have only that one
        fixed.
      </p>

      <DocsHeading id="widths">Check phone and tablet widths</DocsHeading>
      <p className={P}>
        Three buttons switch between full width, tablet (768 px) and phone
        (390 px), or drag the handle at the page&rsquo;s edge to any width.
        Only the width changes: the page isn&rsquo;t told it&rsquo;s on a phone.
        Inspect the page opens the developer tools.
      </p>

      <DocsHeading id="sign-ins">Let agents sign in to websites</DocsHeading>
      <GuideLesson lesson="claude-code-website-login" />
      <p className={`mt-4 mb-4 ${P}`}>
        Agents don&rsquo;t browse in the Browser tab. Each project gives them a
        Chrome of their own, apart from your everyday one, that stays signed in
        between runs. This part is in beta.
      </p>
      <InstallStepsList steps={SIGN_IN} />
      <p className={`mt-4 mb-4 ${P}`}>
        The agent asks by running <CliCommand>lpm signin</CliCommand>,
        which the{" "}
        <DocLink href={docsPath("ask-your-agent")}>lpm skills</DocLink>{" "}teach
        it. It only hears whether it&rsquo;s signed in.
      </p>
      <GuideList
        items={[
          "No login saved? Choose I'll sign in myself on the card, sign in, and press Done. lpm then offers to save that login for next time.",
          "Import from Chrome reads the passwords file you export from Chrome and saves only the logins you tick. Delete the file afterwards: its passwords are in plain text.",
          "A login is for the project that saved it, with its duplicates and worktrees. You can share it with other projects.",
          "Activity lists every sign-in. Stop and sign out everywhere closes every agent browser, signs agents out of every site, and puts logins set to Always back on Ask me.",
          "Logins are kept encrypted on your computer. Your phone answers the card, and never gets a password.",
          "Once an agent is signed in, it can do on that site what you can. Keep Ask me or Touch ID on email and money.",
        ]}
      />
      <Callout title="What it needs">
        <p>
          Chrome, Chromium, Edge or Brave, on macOS, Windows or Linux. Projects
          added as a single folder over SSH don&rsquo;t have an agent browser.
          On a Linux server you drive from this computer, the logins stay here,
          and the card shows here and on your phone.
        </p>
      </Callout>

      <GuideMore
        links={[
          { href: WEBSITE_LOGIN_PATH, label: "Claude Code and Codex website login" },
          { href: SECURITY_PATH, label: "security at lpm" },
          { href: docsPath("services"), label: "services" },
        ]}
      />
    </Section>
  );
}
