import { platform, type Platform } from "./platform";

// How a test banner went (bannertest.rs). The system never says that a banner
// was seen, so "sent" is as far as lpm can tell.
export type BannerTest = "sent" | "inFront" | "turnedOff" | "noBanners" | "noDesktop";

const SYSTEM: Record<Platform, string> = { macos: "macOS", windows: "Windows", linux: "Your desktop" };
const QUIET_MODE: Record<Platform, string> = {
  macos: "or a Focus is on",
  windows: "or Do not disturb is on",
  linux: "or its do not disturb is on",
};

// Every Linux desktop has notification settings of its own.
export const hasNotificationSettings = (p: Platform = platform) => p !== "linux";

export function bannerTestWords(result: BannerTest, p: Platform = platform): string {
  switch (result) {
    case "sent":
      return `Sent. If you didn't see it, ${p === "linux" ? "your desktop" : SYSTEM[p]} doesn't show lpm's banners, ${QUIET_MODE[p]}.`;
    case "inFront":
      return "Not sent: lpm was still in front, and banners come only while another app is.";
    case "turnedOff":
      return `Not sent: ${SYSTEM[p]} has notifications turned off for lpm.`;
    case "noBanners":
      return `Not sent: ${SYSTEM[p]} is set to show no banners for lpm.`;
    case "noDesktop":
      return "Not sent: this computer has no desktop to show banners on.";
  }
}
