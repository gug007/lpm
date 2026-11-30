import type { Metadata } from "next";
import { WhyLeaving } from "./_components/why-leaving";

const TITLE = "lpm is uninstalled";
const DESCRIPTION = "Tell us in one click what made you uninstall lpm, so we can fix it.";

// The Windows uninstaller opens this page after it removes lpm (hooks.nsh).
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: "/uninstalled",
    siteName: "lpm",
  },
};

export default function UninstalledPage() {
  return <WhyLeaving />;
}
