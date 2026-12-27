import { OpenNotificationSettings } from "../bridge/commands";
import { toast } from "./notifications/toast";
import { platform, type Platform } from "./platform";

// How a test banner went (bannertest.rs). The system never says that a banner
// was seen, so "sent" is as far as lpm can tell.
export type BannerTest = "sent" | "inFront" | "turnedOff" | "noBanners" | "noDesktop";

/** What the system's settings do to lpm's banners. */
export type BannersOff = Extract<BannerTest, "turnedOff" | "noBanners">;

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

export function bannersOffWords(off: BannersOff, p: Platform = platform): { title: string; detail: string } {
  return {
    title: `${SYSTEM[p]} is not showing banners from lpm`,
    detail:
      off === "turnedOff"
        ? "Notifications are off for lpm, so nothing ticked under Banner reaches you"
        : "lpm's notifications come without a banner, so nothing ticked under Banner shows on screen",
  };
}

export const openNotificationSettings = () =>
  OpenNotificationSettings().catch((err: unknown) =>
    toast.error("Couldn't open the notification settings", { description: String(err) }),
  );
