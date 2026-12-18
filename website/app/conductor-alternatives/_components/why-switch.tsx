import { SectionHeader } from "@/components/section-header";
import { CONDUCTOR_FACTS } from "@/lib/rival-facts";

const REASONS = [
  {
    title: "It runs only on a Mac",
    body: "Conductor's install guide says it is not available for Windows or Linux yet, and offers a sign-up to hear when it is.",
  },
  {
    title: "Its source isn't public",
    body: "There is no public repository to read or fork. Every other app on this list publishes its code under an open-source license.",
  },
  {
    title: "The cloud parts need a paid plan",
    body: `Cloud workspaces need one of its ${CONDUCTOR_FACTS.cloudPlans} plans, and its site lists no prices for them.`,
  },
  {
    title: "The Meta news",
    body: `Announcing on November 4, 2026 that it was joining Meta, Conductor said its cloud would shut down within weeks. The same page now says plans have changed and Conductor is still being developed, and releases go on: the latest is ${CONDUCTOR_FACTS.latestRelease}.`,
  },
];

export default function WhySwitch() {
  return (
    <section className="py-16 sm:py-20">
      <div className="max-w-5xl mx-auto px-6">
        <SectionHeader
          eyebrow="Why people look"
          title="Why look past Conductor at all"
          description="Conductor is a good app, and if you are happy with it on a Mac there is no rush to leave. These are the reasons people give for looking."
          className="mb-10"
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {REASONS.map((reason) => (
            <li
              key={reason.title}
              className="rounded-2xl border border-gray-200 p-5 dark:border-gray-800"
            >
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                {reason.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {reason.body}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
