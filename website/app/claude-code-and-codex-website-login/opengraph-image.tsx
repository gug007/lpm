import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from "@/lib/og-template";

export const alt = "lpm: let Claude Code and Codex log in to websites without seeing your password.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogImage({
    headline: ["Claude Code and Codex", "log in to websites.", "Your password stays yours."],
    subline:
      "An agent finds a site signed out, you allow it on your computer or phone, and lpm types the saved login and two-factor code in itself. The agent only hears “signed in”.",
    eyebrow: "Agent website sign-in",
  });
}
