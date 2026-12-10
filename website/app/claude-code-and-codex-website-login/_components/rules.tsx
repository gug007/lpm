import { Fingerprint, Hand, LogIn, Zap } from "lucide-react";
import { SectionHeader } from "@/components/section-header";

const RULES = [
  {
    icon: Hand,
    name: "Ask me",
    when: "The default",
    body: "Each sign-in waits on a card on your computer and in lpm Link on your phone, with Allow and Deny. Tick Always on the card to stop being asked for that login.",
  },
  {
    icon: Fingerprint,
    name: "Ask with Touch ID",
    when: "Suggested for email and money",
    body: "Allow asks for Touch ID or your Mac password, or Face ID when you answer on your phone. lpm suggests it for email, banking, payments and the big accounts that unlock all the others.",
  },
  {
    icon: Zap,
    name: "Always",
    when: "For test accounts and staging",
    body: "lpm signs the agent in with no card at all, so an automation at 3 a.m. never stalls on a login. It still lands in Activity, and lpm warns you before you choose it for an account that reaches your email or money.",
  },
  {
    icon: LogIn,
    name: "I always sign in myself",
    when: "lpm keeps no password",
    body: "For the accounts you'd rather type yourself. The card opens the site where the agents browse, you sign in by hand, and the agent waits until you press Done.",
  },
];

export default function Rules() {
  return (
    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="You decide"
          title="Choose when an agent may use each login"
          description="Every saved login has its own rule, and you can change it any time from Browser & Sign-ins."
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {RULES.map(({ icon: Icon, name, when, body }) => (
            <li key={name} className="rounded-2xl border border-gray-200 p-5 sm:p-6 dark:border-gray-800">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700 dark:bg-gray-800/70 dark:text-gray-200">
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{name}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{when}</p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-6 max-w-2xl text-center text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
          Deny means no: the agent is told not to ask again and to tell you what it needed the site for. Ask with
          Touch ID is offered on Macs.
        </p>
      </div>
    </section>
  );
}
