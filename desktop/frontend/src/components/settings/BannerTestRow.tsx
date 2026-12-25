import { useEffect, useRef, useState } from "react";
import { OpenNotificationSettings, TestBanner } from "../../../bridge/commands";
import { bannerTestWords, hasNotificationSettings, type BannerTest } from "../../bannerTest";
import { toast } from "../../notifications/toast";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { BTN_SECONDARY } from "../ui/buttons";

// A ticked Banner box says nothing about whether the system lets one through:
// this sends one, with time to leave lpm first.
export function BannerTestRow() {
  const [waiting, setWaiting] = useState(false);
  const [result, setResult] = useState<BannerTest | null>(null);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const test = async () => {
    setWaiting(true);
    setResult(null);
    try {
      const how = await TestBanner();
      if (shown.current) setResult(how);
    } catch (err) {
      toast.error("Couldn't send a test banner", { description: String(err) });
    } finally {
      if (shown.current) setWaiting(false);
    }
  };
  const openSettings = () =>
    OpenNotificationSettings().catch((err: unknown) =>
      toast.error("Couldn't open the notification settings", { description: String(err) }),
    );

  return (
    <SettingsRow
      {...rowProps("notifications.testBanner")}
      below={
        <p role="status" className="text-[11px] text-[var(--text-secondary)]">
          {waiting ? "Switch to another app now." : result && bannerTestWords(result)}
        </p>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {hasNotificationSettings() && (
          <button type="button" onClick={() => void openSettings()} className={BTN_SECONDARY}>
            System settings
          </button>
        )}
        <button type="button" onClick={() => void test()} disabled={waiting} className={BTN_SECONDARY}>
          {waiting ? "Sending…" : "Send a test"}
        </button>
      </div>
    </SettingsRow>
  );
}
