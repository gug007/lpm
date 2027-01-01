import { useEffect } from "react";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { SettingsRow } from "../SettingsRow";
import { BTN_SECONDARY } from "../ui/buttons";
import { ConfirmNote } from "../ui/ConfirmNote";
import { LOCAL_COMMANDS } from "./machineCommands";
import { useSettingsTarget } from "./settingsTarget";
import { Spinner } from "./Spinner";
import { installingWords, type VoiceEngine, type VoiceEngineStatus } from "./voiceEngine";

const DESCRIPTION: Record<Exclude<VoiceEngineStatus, "installing">, string> = {
  checking: "Checking...",
  installed: "Installed",
  "not-installed": "Not installed",
  uninstalling: "Uninstalling...",
};

// Installs or removes a free voice on the machine Settings shows.
export function VoiceEngineRow({
  id,
  label,
  download,
  engine,
}: {
  id: "tts.kokoro" | "tts.phonon";
  label: string;
  /** What installing it downloads, when that's worth saying first. */
  download?: string;
  engine: VoiceEngine;
}) {
  const { commands } = useSettingsTarget();
  const status = engine.useEngine((state) => state.status.get(commands)) ?? "checking";
  const progress = engine.useEngine((state) => (commands === LOCAL_COMMANDS ? state.progress : null));
  const [confirmed, flashConfirmed] = useConfirmFlash();

  useEffect(() => {
    const check = () => void engine.check(commands);
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [engine, commands]);

  const change = async (run: VoiceEngine["install"]) => {
    if (await run(commands)) flashConfirmed();
  };

  const description =
    status === "installing"
      ? installingWords(progress)
      : status === "not-installed" && download
        ? `Not installed · ${download} download`
        : DESCRIPTION[status];

  return (
    <SettingsRow id={id} label={label} description={description}>
      {confirmed ? (
        <ConfirmNote>{status === "installed" ? "Installed" : "Uninstalled"}</ConfirmNote>
      ) : status === "installed" ? (
        <button onClick={() => void change(engine.uninstall)} className={BTN_SECONDARY}>Uninstall</button>
      ) : status === "not-installed" ? (
        <button onClick={() => void change(engine.install)} className={BTN_SECONDARY}>Install</button>
      ) : (
        <Spinner />
      )}
    </SettingsRow>
  );
}
