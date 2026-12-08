import { SectionHeader } from "@/components/section-header";

const STEPS: { title: string; body: string }[] = [
  {
    title: "Run your agents in lpm",
    body: "Download lpm for Mac, Windows or Linux and start Claude Code or Codex in a project's tab, as you would in any terminal.",
  },
  {
    title: "Pair lpm Link on your iPhone",
    body: "Install lpm Link from the App Store and scan the QR code under + above your projects → Phone. No account, no sign-in.",
  },
  {
    title: "Install it on your Watch",
    body: "In the Watch app on your iPhone, find lpm under Available Apps and tap Install. If automatic app install is on, it's already there.",
  },
  {
    title: "Add it to your watch face",
    body: "Touch and hold the face, tap Edit, swipe to Complications and choose lpm. It also goes in the Smart Stack.",
  },
];

const NEEDS = [
  "Apple Watch with watchOS 10 or later",
  "lpm Link on the iPhone it's paired with",
  "lpm on your computer, paired with lpm Link",
];

export default function Setup() {
  return (
    <section id="get-it" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="Set up"
          title="Get it on your Watch"
          description="Four steps, and the Watch app comes with lpm Link, so there's nothing else to buy or sign up for."
          className="mb-10"
        />
        <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
          <ol className="grid gap-6">
            {STEPS.map(({ title, body }, i) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-900 text-sm font-semibold text-white dark:bg-white dark:text-gray-900">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
                </div>
              </li>
            ))}
          </ol>
          <aside className="h-fit rounded-2xl border border-gray-200 p-6 dark:border-gray-800">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">What you need</h3>
            <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm text-gray-600 dark:text-gray-400">
              {NEEDS.map((need) => (
                <li key={need}>{need}</li>
              ))}
            </ul>
            <p className="mt-5 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
              Your Watch reaches your computer through your iPhone, so keep it nearby. Out of reach, the Watch keeps
              the last list and says how old it is. Answers need your Watch unlocked on your wrist.
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}
