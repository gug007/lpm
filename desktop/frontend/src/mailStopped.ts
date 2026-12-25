import { useAppStore } from "./store/app";

export const MAIL_STOPPED_EVENT = "mail-stopped";

// A mail account that stopped listening while an automation needs it, in the
// words of the computer it's on (mail_stopped.rs).
export interface MailStoppedNotice {
  id: string;
  title: string;
  text: string;
  // The connected computer it's on; null for this one.
  slug: string | null;
}

export function openMailAccounts(slug: string | null): void {
  const { openMachineSettings, openSettingsTab, setSettingsTab } = useAppStore.getState();
  if (!slug) {
    openSettingsTab("mail");
    return;
  }
  openMachineSettings(slug);
  setSettingsTab("mail");
}
