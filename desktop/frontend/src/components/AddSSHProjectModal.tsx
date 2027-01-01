import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "./ui/Modal";
import { XIcon } from "./icons";
import { slugify } from "../slugify";
import { useAppStore } from "../store/app";
import { ListSSHHosts } from "../../bridge/commands";
import { MACHINE } from "../machineWords";
import { LinuxHostHint } from "./server/LinuxHostHint";
import { SshFolderBrowserModal } from "./ssh-project/SshFolderBrowserModal";
import { MANUAL_HOST } from "./ssh-project/SshHostOptions";
import { SshHostPicker } from "./ssh-project/SshHostPicker";
import { SshProjectFields } from "./ssh-project/SshProjectFields";
import { SshServerQuestionModal } from "./ssh-project/SshServerQuestionModal";
import { useSshHostLine } from "./ssh-project/useSshHostLine";
import type { main } from "../../bridge/models";
import {
  EMPTY_SSH_PROJECT,
  sshConfigFields,
  sshProjectOn,
  sshProjectSchema,
  sshTargetOf,
  type SshProjectForm,
} from "../forms/sshProject";
import { modalErrorBannerClass } from "../forms/styles";
import { errorText } from "../hooks/useJobCommands";
import { useSshCheck } from "../hooks/useSshCheck";
import { useSshProjectName } from "../hooks/useSshProjectName";
import { sshServers } from "../sshConfigHosts";
import { nameProblem } from "../sshProjectName";

const SECONDARY_BUTTON =
  "rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40";
const SERVER_FIELDS = ["host", "user", "port", "key"] as const;

export function AddSSHProjectModal() {
  const open = useAppStore((s) => s.sshModalOpen);
  const prefill = useAppStore((s) => s.sshPrefill);
  const adding = useAppStore((s) => s.addingSSHProject);
  const onClose = useAppStore((s) => s.closeSSHModal);
  const onCreate = useAppStore((s) => s.addSSHProject);
  const setUpLinuxHost = useAppStore((s) => s.setUpLinuxHost);

  // Null until the SSH config has been read.
  const [sshHosts, setSshHosts] = useState<main.SSHConfigHost[] | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [picker, setPicker] = useState("");
  const [browsing, setBrowsing] = useState(false);

  const form = useForm<SshProjectForm>({
    resolver: zodResolver(sshProjectSchema),
    defaultValues: EMPTY_SSH_PROJECT,
    mode: "onBlur",
  });
  const { getValues, handleSubmit, watch, setError, setValue, reset } = form;
  const hostLine = useSshHostLine(form);
  const check = useSshCheck(open);
  const { clear: forgetCheck } = check;
  const busy = adding || check.checking;

  useEffect(() => {
    if (!open) return;
    reset(prefill ? sshProjectOn(prefill) : EMPTY_SSH_PROJECT);
    setSubmitError("");
    setPicker(prefill ? MANUAL_HOST : "");
    setBrowsing(false);
    let cancelled = false;
    void ListSSHHosts()
      .catch(() => [])
      .then((saved: main.SSHConfigHost[] | null) => {
        if (cancelled) return;
        const hosts = sshServers(saved ?? []);
        setSshHosts(hosts);
        const known = prefill && hosts.find((h) => h.name === getValues("host"));
        if (!known) return;
        const fields = sshConfigFields(known);
        for (const field of SERVER_FIELDS) {
          if (!getValues(field)) setValue(field, fields[field]);
        }
        setPicker(known.name);
      });
    return () => {
      cancelled = true;
    };
  }, [open, prefill, getValues, reset, setValue]);

  // The list of hosts arrives above the fields and pushes the one the form
  // opened on out of a short window.
  useEffect(() => {
    if (open && prefill) document.activeElement?.scrollIntoView?.({ block: "nearest" });
  }, [open, prefill, sshHosts]);

  const applyPicker = (val: string) => {
    setPicker(val);
    const match = sshHosts?.find((h) => h.name === val);
    const server = match ? sshConfigFields(match) : EMPTY_SSH_PROJECT;
    for (const field of SERVER_FIELDS) setValue(field, server[field]);
  };

  const picks = sshHosts !== null && sshHosts.length > 0;
  const showFields = picker !== "" || (sshHosts !== null && !picks);
  const host = watch("host");

  // If the user edits the Host field after picking a configured host, the
  // dropdown's "selected" label would silently lie about what they're
  // connecting to. Switch the picker to manual mode so the UI matches the
  // form state.
  useEffect(() => {
    if (picker !== "" && picker !== MANUAL_HOST && host !== picker) setPicker(MANUAL_HOST);
  }, [host, picker]);

  const applyName = useCallback(
    (name: string) => {
      setValue("name", name);
      form.clearErrors("name");
    },
    [form, setValue],
  );
  const name = useSshProjectName({ open, dir: watch("dir"), user: watch("user"), host, apply: applyName });

  // What the server said is about the fields it was asked with.
  useEffect(() => {
    const typing = watch((_, { name: field }) => {
      if (field && field !== "name") forgetCheck();
    });
    return () => typing.unsubscribe();
  }, [watch, forgetCheck]);

  // Once the fields can be typed in again.
  useEffect(() => {
    const field = check.fault?.field;
    if (!field) return;
    const timer = setTimeout(() => form.setFocus(field));
    return () => clearTimeout(timer);
  }, [check.fault, form]);

  const add = async (values: SshProjectForm) => {
    forgetCheck();
    const projectName = slugify(values.name);
    try {
      await onCreate({ ...sshTargetOf(values), name: projectName, port: Number(values.port) || 22, dir: values.dir });
    } catch (err) {
      const said = err == null ? "Connection failed" : errorText(err);
      const problem = nameProblem(said, projectName);
      // Marked once the fields can be typed in again, so the caret lands there.
      if (problem) setTimeout(() => setError("name", { message: problem }, { shouldFocus: true }));
      else setSubmitError(said);
    }
  };
  const tryServer = async (values: SshProjectForm, trustHost: boolean) => {
    setSubmitError("");
    if (await check.run({ ...sshTargetOf(values), dir: values.dir.trim() }, trustHost)) await add(values);
  };
  const submit = handleSubmit((values) => tryServer(values, false));
  const onSubmit = (e: FormEvent) => {
    hostLine.settle();
    void submit(e);
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        closeOnBackdrop={!adding}
        closeOnEscape={!adding}
        zIndexClassName="z-[60]"
        contentClassName="flex max-h-[calc(100vh-2rem)] w-[460px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
      >
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-col">
          <div className="flex items-start justify-between">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Add an SSH project</h3>
            <button
              type="button"
              onClick={onClose}
              disabled={adding}
              aria-label="Close"
              className="-mr-1 -mt-1 rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <XIcon />
            </button>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Opens one folder on a server as a project. Its terminals, services and actions run over SSH from{" "}
            {MACHINE.thisMachine}, and nothing is installed on the server.
          </p>

          {!prefill && <LinuxHostHint disabled={busy} onSetUp={setUpLinuxHost} />}

          {submitError && (
            <div role="alert" className={`mt-4 ${modalErrorBannerClass}`}>
              Couldn't add the SSH project. {submitError}
            </div>
          )}
          {check.fault && (
            <div role="alert" className={`mt-4 select-text [overflow-wrap:anywhere] ${modalErrorBannerClass}`}>
              {check.fault.words}
            </div>
          )}

          {picks && (
            <SshHostPicker hosts={sshHosts} value={picker} disabled={busy} onChange={applyPicker} />
          )}

          {/* Only the fields scroll, so a short window still reaches Add
              project: the host list drops down over them, and a scrolling
              form would clip it. */}
          {showFields && (
            <div
              className={`${picks ? "mt-3" : "mt-4"} grid min-h-0 grid-cols-[1fr_120px] gap-3 overflow-y-auto`}
            >
              <SshProjectFields
                form={form}
                busy={busy}
                focus={!prefill ? "host" : prefill.user ? "dir" : "user"}
                hostLine={hostLine}
                marked={check.fault?.field ?? null}
                nameHint={name.hint}
                onNameTyped={name.typed}
                onNameLeft={name.left}
                onBrowse={() => setBrowsing(true)}
              />
            </div>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={adding}
              className={SECONDARY_BUTTON}
            >
              Cancel
            </button>
            {check.fault && (
              <button type="button" onClick={handleSubmit(add)} className={SECONDARY_BUTTON}>
                Add anyway
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !showFields}
              className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-40"
            >
              {adding ? "Creating…" : check.checking ? "Connecting…" : check.fault ? "Try again" : "Add project"}
            </button>
          </div>
        </form>
      </Modal>
      {open && browsing && (
        <SshFolderBrowserModal
          ssh={sshTargetOf(getValues())}
          startPath={getValues("dir")}
          onChoose={(path) => {
            setValue("dir", path);
            setBrowsing(false);
          }}
          onClose={() => setBrowsing(false)}
        />
      )}
      {open && check.question && (
        <SshServerQuestionModal
          ssh={sshTargetOf(getValues())}
          question={check.question}
          onTrust={() => void tryServer(getValues(), true)}
          onRetry={() => void tryServer(getValues(), false)}
          onCancel={forgetCheck}
        />
      )}
    </>
  );
}
