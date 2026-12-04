import { copyToClipboard } from "./copyToClipboard";
import { toast } from "./notifications/toast";

// The browser not taking a link is trouble on this computer, not in lpm, and
// the link can be anything the person clicked, terminal output included, so it
// stays out of crash reports.
export function linkNotOpened(url: string): void {
  toast.warning("Couldn't open the link", {
    id: "link-not-opened",
    description: "Copy it and paste it into your browser instead.",
    action: {
      label: "Copy link",
      onClick: () => void copyToClipboard(url).then((ok) => ok && toast.success("Link copied")),
    },
  });
}
