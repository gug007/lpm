import { SectionHeader } from "@/components/section-header";

const CASES = [
  {
    title: "Authenticator codes",
    body: "Paste the site's setup key, or its otpauth:// link, when you save the login. lpm makes the six-digit codes itself and types the current one after the password, the way your authenticator app would.",
  },
  {
    title: "Codes by text or email",
    body: "Choose “Ask me for the code”. When the site asks, the card on your computer and on your phone gets a code field. You type it there, lpm types it into the page, and keeps it nowhere.",
  },
  {
    title: "A prompt on your phone, or a security key",
    body: "When the site waits for you to approve the sign-in, tap Yes in its app, or touch a security key or passkey, the card says so, and lpm waits until the page moves on.",
  },
  {
    title: "“Continue with Google”, GitHub or Microsoft",
    body: "A login saved for Google also signs the agent in to apps that use Continue with Google. lpm presses only the button that names that provider, picks your saved account and signs in on Google's own page. GitHub and Microsoft work the same way.",
  },
  {
    title: "Sign-in forms on two pages",
    body: "Username on one page and password on the next, or a home page with Log in in its header: lpm follows them as a person would, and types only once the form is on the saved login's own site.",
  },
  {
    title: "Sites you sign in to yourself",
    body: "Choose “I'll sign in myself” on the card and the site opens where the agents browse. Press Done when you're in. lpm then offers to save what you typed for the agents, and keeps nothing unless you say so.",
  },
];

export default function TwoFactor() {
  return (
    <section className="bg-gray-50/70 py-16 sm:py-20 dark:bg-white/[0.02]">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          eyebrow="Real sign-in pages"
          title="Two-factor codes, phone prompts and “Continue with Google”"
          description="Sign-in pages are rarely one form and one button. lpm handles the steps that usually stop an agent."
        />
        <ul className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {CASES.map(({ title, body }) => (
            <li key={title}>
              <h3 className="text-[15px] font-semibold text-gray-950 dark:text-white">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
