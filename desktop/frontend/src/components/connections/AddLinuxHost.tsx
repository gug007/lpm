import { useRef, useState } from "react";
import { parseSshTarget, sshAccount, SSH_TARGET_HINT } from "../../peer/sshTarget";
import { folderInstead, setupProgressText } from "../../peer/serverSetup";
import { useServerSetup } from "../../peer/useServerSetup";
import { useAppStore } from "../../store/app";
import { useSshConfigHosts } from "../../hooks/useSshConfigHosts";
import { matchingSshHosts } from "../../sshConfigHosts";
import { Row } from "./GroupedList";
import { AddRow } from "./AddRow";
import { SshConfigHostList } from "../ssh-project/SshConfigHostList";
import { CheckboxInput } from "../settings/CheckboxInput";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import { FIELD_CLASS } from "./fieldClass";
import { ServerSetupSteps } from "./ServerSetupSteps";
import { ServerSetupQuestion } from "./ServerSetupQuestion";
import { SetupFailureNotice } from "./SetupFailureNotice";

// Adding a server is one field, because the user already has exactly one string
// for it: what they type after `ssh`. Everything else — installing lpm there,
// getting an invite out of it, forwarding its port — is work lpm can do with that
// string, and asking them to do it by hand is asking them to move a pairing secret
// through a clipboard.
export function AddLinuxHost({ refresh }: { refresh: () => Promise<void> }) {
  // A setup goes on while the row is folded; "itself" is the row opened again by
  // what it stopped on, which leaves the keyboard where it is.
  const [open, setOpen] = useState<false | "byHand" | "itself">(false);
  const [value, setValue] = useState("");
  const [install, setInstall] = useState(true);
  const openSSHProjectFor = useAppStore((s) => s.openSSHProjectFor);
  const setup = useServerSetup();
  const field = useRef<HTMLInputElement>(null);
  const configHosts = useSshConfigHosts(!!open);
  const suggesting = !setup.steps && !setup.failure && matchingSshHosts(configHosts, value).length > 0;

  const target = parseSshTarget(value);
  const host = target?.host ?? "the server";
  const unreadable = !target && value.trim() !== "";
  const folderTarget = folderInstead(setup.failure, target);

  const folded = !open && setup.busy && setup.steps;

  const toggle = () => {
    if (open && setup.need) setup.cancel();
    setOpen(open ? false : "byHand");
  };

  // The host names itself during pairing, the same way a pasted invite does,
  // rather than being pinned to the address typed here.
  const done = async (slug: string | null) => {
    if (!slug) {
      setOpen((was) => was || "itself");
      return;
    }
    await refresh();
    setValue("");
    setup.cancel();
    setOpen(false);
  };

  const submit = async () => {
    if (!target || setup.locked) return;
    await done(await setup.start(target, install));
  };

  return (
    <>
      <AddRow
        title={folded ? `Setting up ${host}` : "Add a Linux host"}
        action={folded ? "Show" : "Add host…"}
        description={
          folded
            ? setupProgressText(folded, host)
            : open && unreadable
              ? SSH_TARGET_HINT
              : "Type what you'd type after ssh — lpm installs and pairs itself there."
        }
        expanded={!!open}
        working={setup.busy}
        settingsRow="connections.addLinuxHost"
        onClick={toggle}
      />
      {open && (
        <>
          <Row className="flex-wrap">
            <input
              ref={field}
              autoFocus={open === "byHand"}
              value={value}
              disabled={setup.locked}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submit();
                if (e.key === "Escape" && !setup.locked) setOpen(false);
              }}
              placeholder="user@server"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className={`${FIELD_CLASS} min-w-0 flex-1`}
            />
            <button
              onClick={() => void submit()}
              disabled={!target || setup.locked}
              className={`shrink-0 ${BTN_PRIMARY}`}
            >
              {setup.busy ? "Setting up…" : "Connect"}
            </button>
          </Row>
          {suggesting && (
            <Row>
              <SshConfigHostList
                hosts={configHosts}
                typed={value}
                onPick={(name) => {
                  setValue(name);
                  field.current?.focus();
                }}
              />
            </Row>
          )}
          <Row>
            <label className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
              <CheckboxInput checked={install} onChange={setInstall} />
              Install lpm on the server if it isn't there yet
            </label>
          </Row>
          {setup.steps && (
            <Row>
              <div className="min-w-0 flex-1">
                <ServerSetupSteps
                  steps={setup.steps}
                  host={host}
                  waiting={!!setup.need}
                />
              </div>
            </Row>
          )}
          {setup.need && target && (
            <Row>
              <div className="min-w-0 flex-1">
                <ServerSetupQuestion
                  need={setup.need}
                  autoFocus={open === "byHand"}
                  host={host}
                  account={sshAccount(target)}
                  onAnswer={(answers) => void setup.answer(answers).then(done)}
                  onCancel={setup.cancel}
                />
              </div>
            </Row>
          )}
          {setup.failure && (
            <Row>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                <SetupFailureNotice failure={setup.failure} folder={!!folderTarget} />
                {folderTarget && (
                  <button type="button" onClick={() => openSSHProjectFor(folderTarget)} className={BTN_SECONDARY}>
                    Open a folder over SSH
                  </button>
                )}
              </div>
            </Row>
          )}
        </>
      )}
    </>
  );
}
