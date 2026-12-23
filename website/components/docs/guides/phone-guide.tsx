import { DocLink } from "@/components/config/doc-link";
import { Section } from "@/components/config/section";
import { InstallStepsList } from "@/components/install-steps-list";
import { LINK, P } from "@/components/prose";
import { STATUS_AGENT_NAMES } from "@/lib/app-facts";
import { docsPath } from "@/lib/docs-pages";
import type { InstallStep } from "@/lib/install-steps";
import { APP_STORE_URL, MOBILE_PATH, PLAY_STORE_URL } from "@/lib/links";
import { DocsHeading } from "../docs-heading";
import { GuideLesson } from "../guide-lesson";
import { GuideList } from "../guide-list";
import { GuideMore } from "../guide-more";

const PAIR: InstallStep[] = [
  {
    text: "On your computer, click + above your projects, choose Phone, and turn on Remote control. Phone access is off until you do.",
  },
  {
    text: "Open lpm Link on the phone. Your computer shows up under On this Wi-Fi: tap it, or scan the QR code the computer shows.",
  },
  {
    text: "The computer asks to let this phone in. Check that the codes on both screens match, then click Allow.",
  },
  {
    text: "Your projects are on the phone. Open a terminal tab and tap Take control to type into it; Take control on the computer moves it back.",
  },
];

export function PhoneGuide() {
  return (
    <Section
      title="lpm Link on your phone"
      description="lpm Link is the free app for iPhone, iPad and Android, with an Apple Watch app. It shows your terminals live, sends prompts, and tells you when an agent needs you. Everything still runs on your computer."
    >
      <GuideLesson lesson="connect-iphone" />

      <DocsHeading id="install">Get the app</DocsHeading>
      <p className={P}>
        lpm Link is on the{" "}
        <a
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          App Store
        </a>{" "}
        for iPhone and iPad, and on{" "}
        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          Google Play
        </a>{" "}
        for Android. It has a demo with sample projects, so you can look
        around before pairing anything.
      </p>

      <DocsHeading id="pair">Pair it with your computer</DocsHeading>
      <InstallStepsList steps={PAIR} />

      <DocsHeading id="away">Reach home from anywhere</DocsHeading>
      <p className={P}>
        On your own Wi-Fi the phone reaches the computer directly. Away from
        home, set up Built-in Tailscale on both: one private network for your
        computer and your phone, encrypted end to end, with no Tailscale app
        to install and no ports to open. Sign in with the same Tailscale
        account on each. lpm Link then connects over it on its own.
      </p>

      <DocsHeading id="do">What you can do from the phone</DocsHeading>
      <GuideList
        items={[
          <>
            See which agent is working, done or waiting, and get a push when
            one needs you. Alerts come from {STATUS_AGENT_NAMES}.
          </>,
          "Write prompts in a real composer, with photos, files, / commands and @ mentions. Drafts sync with the same terminal on your computer.",
          "Review uncommitted diffs, discard a file's changes or all of them (with Undo), commit with an AI-written message, pull, push, open a pull request, and merge it once it's ready.",
          "Answer what an agent waits on: a permission prompt, a plan to approve, or a question, and say yes or no when an agent asks to make an image or audio with your keys.",
          "Start and stop projects, run actions, and make copies of a project.",
          <>
            Tell your computer what to do in one sentence with{" "}
            <DocLink href={docsPath("talk")}>Talk</DocLink>, and add or run{" "}
            <DocLink href={docsPath("todos-and-board")}>to-dos</DocLink>.
          </>,
          <>
            Let an agent{" "}
            <DocLink href={docsPath("browser-tab")}>sign in to a website</DocLink>
            , or deny it.
          </>,
          <>
            Create, run, pause and answer{" "}
            <DocLink href={docsPath("automations")}>automations</DocLink>, and
            check Claude and Codex usage limits.
          </>,
        ]}
      />

      <DocsHeading id="watch">On your Apple Watch</DocsHeading>
      <p className={P}>
        lpm Link comes with an Apple Watch app for watchOS 10 or later. It works
        through lpm Link on your iPhone, so there is nothing to pair. If your
        iPhone installs Watch apps on its own, it&rsquo;s already on your Watch;
        if not, open the Watch app on your iPhone and install lpm Link from
        Available Apps.
      </p>
      <GuideList
        items={[
          "Open lpm on the Watch to see every agent and automation waiting on you, with permission prompts and questions first.",
          "Tap one to answer: Deny or Allow, tap one of its choices, or write or say your answer. A tick says it reached your computer.",
          "Tap the mic at the top to Talk: say what to do, check the plan, and approve it.",
          "To see how many need you at a glance, touch and hold your watch face, tap Edit, and pick lpm for a complication, or add it to the Smart Stack.",
        ]}
      />
      <DocsHeading id="good-to-know">Good to know</DocsHeading>
      <GuideList
        items={[
          "The computer has to be awake, with lpm open. Keep awake stops it from sleeping while agents work.",
          "A push is encrypted on your computer, and only your phone can read it.",
          "You can pair several computers and Linux servers, and switch between them in the app.",
          "The Watch answers through your iPhone. Away from it, the Watch still shows the last list and when it updated.",
          "Answering from the Watch needs it unlocked on your wrist, with a passcode set.",
          "The count on your watch face can lag behind; opening lpm on the Watch brings it up to date.",
        ]}
      />

      <GuideMore links={[{ href: MOBILE_PATH, label: "everything lpm Link does" }]} />
    </Section>
  );
}
