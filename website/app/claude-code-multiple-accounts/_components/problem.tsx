import { SectionHeader } from "@/components/section-header";

const PAINS: { title: string; body: string }[] = [
  {
    title: "Claude Code keeps one login per config folder",
    body: "Out of the box that folder is ~/.claude, with one account in it. Moving between a company seat and a personal subscription means /logout and a browser sign-in, or a second folder behind CLAUDE_CONFIG_DIR, started through its own alias in every terminal that should use it, with its own settings, skills and history to keep in step. Do that four times a day and it stops being a login and starts being a tax.",
  },
  {
    title: "Account switchers swap one login for another",
    body: "Tools like claude-swap keep a copy of each login and swap the one Claude Code uses, so every session on your main login changes account at once. Running two accounts side by side means starting each terminal through the tool's own launch command.",
  },
  {
    title: "Work and personal usage blur together",
    body: "Each Claude subscription has its own usage allowance. When one login serves every repo, a heavy afternoon on a side project eats the quota your work project needed — and there's no way to tell which project spent it. When that login hits its limit, the only way onto your other subscription is another logout.",
  },
];

export default function Problem() {
  return (
    <section className="py-20 sm:py-24">
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow="The problem"
          title="Three Claude accounts, one CLI, endless juggling"
          description="Company seat, client seat, personal subscription — plenty of developers hold several Claude accounts. The tooling assumes you have one."
        />
        <div className="space-y-8">
          {PAINS.map(({ title, body }) => (
            <div
              key={title}
              className="rounded-2xl border border-gray-200 dark:border-gray-800 p-6"
            >
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-2">
                {title}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                {body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
