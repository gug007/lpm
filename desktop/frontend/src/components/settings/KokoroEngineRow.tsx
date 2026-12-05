import { useEffect } from "react";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { SettingsRow } from "../SettingsRow";
import { BTN_SECONDARY } from "../ui/buttons";
import { ConfirmNote } from "../ui/ConfirmNote";
import { checkKokoro, installKokoro, uninstallKokoro, useKokoroEngines, type KokoroStatus } from "./kokoroEngine";
import { useSettingsTarget } from "./settingsTarget";
import { Spinner } from "./Spinner";

const KOKORO_DESCRIPTION: Record<KokoroStatus, string> = {
  checking: "Checking...",
  installed: "Installed",
  "not-installed": "Not installed",
  installing: "Installing...",
  uninstalling: "Uninstalling...",
};

export function KokoroEngineRow() {
  const { commands } = useSettingsTarget();
  const status = useKokoroEngines((state) => state.status.get(commands)) ?? "checking";
  const [confirmed, flashConfirmed] = useConfirmFlash();

  useEffect(() => {
    void checkKokoro(commands);
  }, [commands]);

  const handleInstall = async () => {
    if (await installKokoro(commands)) flashConfirmed();
  };

  const handleUninstall = async () => {
    if (await uninstallKokoro(commands)) flashConfirmed();
  };

  return (
    <SettingsRow id="tts.kokoro" label="Kokoro Engine" description={KOKORO_DESCRIPTION[status]}>
      {confirmed ? (
        <ConfirmNote>{status === "installed" ? "Installed" : "Uninstalled"}</ConfirmNote>
      ) : status === "installed" ? (
        <button onClick={handleUninstall} className={BTN_SECONDARY}>Uninstall</button>
      ) : status === "not-installed" ? (
        <button onClick={handleInstall} className={BTN_SECONDARY}>Install</button>
      ) : (
        <Spinner />
      )}
    </SettingsRow>
  );
}
