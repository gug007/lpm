import { toast } from "./notifications/toast";
import { saveSettings } from "./store/settings";

const save = (appTipsDismissed: boolean): Promise<boolean> =>
  saveSettings({ appTipsDismissed }).then(
    () => true,
    (err: unknown) => {
      toast.error(String(err));
      return false;
    },
  );

/** No more tips in any project's footer, as App tips turned off in Settings. */
export async function hideTips(): Promise<void> {
  if (!(await save(true))) return;
  toast("Tips are hidden. You can show them again in Settings › Terminal", {
    action: { label: "Undo", onClick: () => void save(false) },
  });
}
