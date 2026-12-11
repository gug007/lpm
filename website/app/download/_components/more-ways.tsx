import { History, RefreshCw, Server, Smartphone } from "lucide-react";
import Link from "next/link";
import { FeatureCard } from "@/components/feature-card";
import { LINK } from "@/components/prose";
import { SectionHeader } from "@/components/section-header";
import { PHONE_APP_LABEL } from "@/lib/app-facts";
import { docsPath } from "@/lib/docs-pages";
import {
  ALL_RELEASES_URL,
  CHANGELOG_PATH,
  LINUX_HOST_PATH,
  MOBILE_PATH,
} from "@/lib/links";

export function MoreWays() {
  return (
    <section id="more" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeader
          title="Phones, servers and other versions"
          className="mb-10"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FeatureCard icon={Smartphone} title={PHONE_APP_LABEL}>
            lpm Link for iPhone and Android drives the lpm on your computer, so
            install that first.{" "}
            <Link href={MOBILE_PATH} className={LINK}>
              Get lpm Link
            </Link>
          </FeatureCard>
          <FeatureCard icon={Server} title="A Linux server">
            lpm runs on a server with no screen, and you drive it from your
            computer. The desktop app installs it there over SSH.{" "}
            <Link href={LINUX_HOST_PATH} className={LINK}>
              Add a server
            </Link>
          </FeatureCard>
          <FeatureCard icon={History} title="Older versions">
            Every release stays on GitHub with its files and checksums.{" "}
            <a href={ALL_RELEASES_URL} className={LINK}>
              All releases
            </a>{" "}
            ·{" "}
            <Link href={CHANGELOG_PATH} className={LINK}>
              What changed
            </Link>
          </FeatureCard>
          <FeatureCard icon={RefreshCw} title="Updates">
            lpm checks for a new version at launch and once a day, and shows it
            in the sidebar. Settings has a Beta channel too.{" "}
            <Link href={`${docsPath("install")}#updates`} className={LINK}>
              How updates work
            </Link>
          </FeatureCard>
        </div>
      </div>
    </section>
  );
}
