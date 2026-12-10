import type { Metadata } from "next";
import { DemoSection } from "@/components/home/demo";
import { RelatedPages } from "@/components/related-pages";
import { AUTOMATIONS_PATH, MOBILE_PATH, SECURITY_PATH, WEBSITE_LOGIN_PATH } from "@/lib/links";
import { breadcrumbJsonLd, jsonLdString, webPageJsonLd, youtubeLessonJsonLd } from "@/lib/structured-data";
import AgentBrowser from "./_components/agent-browser";
import Compare from "./_components/compare";
import Control from "./_components/control";
import Cta from "./_components/cta";
import { SIGNIN_DEMO } from "./_components/demo-tour";
import Faq from "./_components/faq";
import Hero from "./_components/hero";
import HowItWorks from "./_components/how-it-works";
import LoginLesson from "./_components/login-lesson";
import Rules from "./_components/rules";
import TwoFactor from "./_components/two-factor";
import WhyNotPaste from "./_components/why-not-paste";

// Autocomplete leads with "claude code website login", "can claude code login
// to websites", "claude code password manager" and "ai agent password
// manager"; "playwright mcp login" and "codex browser login" sit close by.
const TITLE = "Claude Code & Codex Website Login, No Password Shared";
const SOCIAL_TITLE = "Let Claude Code and Codex Log In to Websites Without Seeing Your Password";
const DESCRIPTION =
  "Let Claude Code and Codex sign in to Sentry, Linear or GitHub when a session expires: you allow it, and lpm types the login and 2FA code itself.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "claude code website login",
    "can claude code login to websites",
    "claude code password manager",
    "claude code log in to website",
    "codex browser login",
    "codex website login",
    "ai agent password manager",
    "can ai agents login to websites",
    "ai agent login to website",
    "playwright mcp login",
    "playwright mcp login credentials",
    "chrome devtools mcp login",
    "claude code 2fa",
    "claude code 1password",
  ],
  alternates: {
    canonical: WEBSITE_LOGIN_PATH,
  },
  openGraph: {
    title: SOCIAL_TITLE,
    description: DESCRIPTION,
    type: "website",
    url: WEBSITE_LOGIN_PATH,
    siteName: "lpm",
  },
  twitter: {
    card: "summary_large_image",
    title: SOCIAL_TITLE,
    description: DESCRIPTION,
  },
};

const structuredData = [
  webPageJsonLd({
    title: TITLE,
    description: DESCRIPTION,
    path: WEBSITE_LOGIN_PATH,
    about: [
      "Claude Code website login",
      "Codex website login",
      "AI agent password manager",
      "AI agent browser authentication",
      "Two-factor authentication for AI agents",
    ],
  }),
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Let agents log in to websites", path: WEBSITE_LOGIN_PATH },
  ]),
  youtubeLessonJsonLd("claude-code-website-login"),
];

export default function WebsiteLoginPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
      />
      <Hero />
      <DemoSection {...SIGNIN_DEMO} />
      <WhyNotPaste />
      <HowItWorks />
      <Rules />
      <TwoFactor />
      <AgentBrowser />
      <Control />
      <Compare />
      <LoginLesson />
      <Faq />
      <RelatedPages
        links={[
          {
            href: AUTOMATIONS_PATH,
            title: "Schedule Claude Code tasks",
            description:
              "Run Claude Code or Codex on a schedule. With an Always login, a 3 a.m. run never stops at a sign-in page.",
          },
          {
            href: MOBILE_PATH,
            title: "lpm Link on your phone",
            description:
              "Allow an agent's sign-in, type a code or answer its questions from iPhone or Android.",
          },
          {
            href: SECURITY_PATH,
            title: "Security at lpm",
            description:
              "What lpm keeps on your computer, what leaves it, and how saved logins are locked.",
          },
        ]}
      />
      <Cta />
    </>
  );
}
