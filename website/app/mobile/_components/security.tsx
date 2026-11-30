import { Globe, KeyRound, Laptop, ShieldCheck, type LucideIcon } from "lucide-react";
import { FeatureCard } from "@/components/feature-card";
import { SectionHeader } from "@/components/section-header";
import { YouTubeVideo } from "@/components/youtube-video";

const CARDS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: KeyRound,
    title: "No account, paired by QR code",
    body: "There is no account and no sign-in. Scan a one-time QR code from + above your projects → Phone, or tap a nearby Mac and approve it there. Pairing issues a token that stays on your phone, in the Keychain on iPhone or encrypted with an Android Keystore key, and your Mac only ever stores its hash.",
  },
  {
    icon: Laptop,
    title: "Your code stays between phone and Mac",
    body: "Your phone connects directly to your Mac, with no server in the middle. Terminal output, keystrokes, diffs, and files never pass through anyone else. The one thing that leaves your network is a push notification, sealed with a key only your phone and your Mac hold.",
  },
  {
    icon: ShieldCheck,
    title: "Off until you switch it on",
    body: "Phone access stays off until you turn on Remote control under + above your projects → Phone. Only paired devices get in, and the app pins your Mac's certificate when you pair. Revoke a phone there and its access is gone instantly, live connection dropped.",
  },
  {
    icon: Globe,
    title: "From anywhere, over Built-in Tailscale",
    body: "On the same Wi-Fi it works out of the box. Away from home, sign in to Built-in Tailscale on the Mac, then in lpm Link with the same account. Your Mac and phone share a private, encrypted network, so it works on cellular too, with no Tailscale app and no open ports.",
  },
];

export default function Security() {
  return (
    <section className="py-20 sm:py-24">
      <div className="max-w-4xl mx-auto px-6">
        <SectionHeader
          eyebrow="Yours, and only yours"
          title="Remote access to your dev machine, on your terms"
          description="The phone controls a real terminal on your Mac, so the connection is private, direct, and revocable, at home or on cellular."
          className="mb-12"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {CARDS.map(({ icon, title, body }) => (
            <FeatureCard key={title} icon={icon} title={title} size="lg">
              {body}
            </FeatureCard>
          ))}
        </div>
        <div className="mx-auto mt-12 max-w-3xl">
          <YouTubeVideo
            lesson="connect-iphone"
            className="rounded-xl shadow-2xl shadow-gray-200/60 ring-1 ring-black/5 dark:shadow-black/40 dark:ring-white/10"
          />
          <p className="mt-4 text-center text-sm text-gray-500 dark:text-gray-400">
            Watch it set up: Remote control, Built-in Tailscale, pairing, and a
            first prompt from the phone.
          </p>
        </div>
      </div>
    </section>
  );
}
