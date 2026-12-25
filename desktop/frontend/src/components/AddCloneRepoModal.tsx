import { useEffect, useState, type ClipboardEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "./ui/Modal";
import { RemoteFolderBrowserModal } from "./RemoteFolderBrowserModal";
import { CloneFolderTaken } from "./CloneFolderTaken";
import { CloneProgressPanel } from "./CloneProgressPanel";
import { XIcon } from "./icons";
import { slugify } from "../slugify";
import { useAppStore } from "../store/app";
import { cloneInput } from "../clone/cloneInput";
import { useCloneOffer } from "../clone/cloneOffer";
import { remoteHost, repoNameFromUrl } from "../clone/gitRemote";
import { useCloneDestination } from "../clone/useCloneDestination";
import { useCloneRun } from "../clone/useCloneRun";
import { BrowseFolder } from "../../bridge/commands";
import { getSettings } from "../store/settings";
import { shortPath } from "../toolkit";
import { gitUrlSchema, projectNameSchema } from "../forms/schemas";
import {
  modalErrorBannerClass,
  modalErrorInputClass,
  modalErrorTextClass,
  modalInputClass,
  modalInputDefaults,
} from "../forms/styles";

const schema = z.object({
  url: gitUrlSchema,
  branch: z.string().trim(),
  destParent: z.string().trim().min(1, "Pick a destination folder."),
  name: projectNameSchema,
});

type FormValues = z.infer<typeof schema>;

const cloningLabel = (percent: number | null | undefined) =>
  percent == null ? "Cloning…" : `Cloning… ${percent}%`;

const DEFAULT_VALUES: FormValues = {
  url: "",
  branch: "",
  destParent: "",
  name: "",
};

export function AddCloneRepoModal() {
  const open = useAppStore((s) => s.cloneModalOpen);
  const onClose = useAppStore((s) => s.closeAddCloneModal);
  const busy = useAppStore((s) => s.addingCloneProject);
  const onCreate = useAppStore((s) => s.addCloneProject);
  const target = useAppStore((s) => s.addProjectTarget);
  const dismissOffer = useCloneOffer((s) => s.dismiss);
  const takePrefill = useCloneOffer((s) => s.takePrefill);
  const run = useCloneRun(target?.slug ?? null);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [stopError, setStopError] = useState("");
  const [browserOpen, setBrowserOpen] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    reset,
    formState: { errors, dirtyFields },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
    mode: "onBlur",
  });

  useEffect(() => {
    if (open) return;
    reset(DEFAULT_VALUES);
    setShowAdvanced(false);
    setSubmitError("");
    setStopError("");
    setBrowserOpen(false);
  }, [open, reset]);

  useEffect(() => {
    if (!open || target) return; // a local default dir is meaningless on a peer
    const dir = getSettings().defaultProjectDirectory;
    if (dir) setValue("destParent", dir, { shouldDirty: false, shouldValidate: true });
  }, [open, target, setValue]);

  useEffect(() => {
    if (!open) return;
    const prefill = takePrefill();
    if (!prefill) return;
    setValue("url", prefill.url, { shouldValidate: true });
    setValue("branch", prefill.branch);
    if (prefill.branch) setShowAdvanced(true);
  }, [open, takePrefill, setValue]);

  // A whole `git clone …` command, or an address without https://, becomes the
  // address it names. True when that changed the text.
  const cleanUrl = (text: string): boolean => {
    const { url: address, branch } = cloneInput(text);
    if (address === text.trim()) return false;
    setValue("url", address, { shouldDirty: true, shouldValidate: true });
    if (branch) {
      setValue("branch", branch, { shouldDirty: true });
      setShowAdvanced(true);
    }
    return true;
  };
  const onPasteUrl = (e: ClipboardEvent<HTMLInputElement>) => {
    const field = e.currentTarget;
    const replacesAll = field.selectionStart === 0 && field.selectionEnd === field.value.length;
    if (replacesAll && cleanUrl(e.clipboardData.getData("text"))) e.preventDefault();
  };

  const url = cloneInput(watch("url")).url;
  const nameDirty = !!dirtyFields.name;
  useEffect(() => {
    if (nameDirty) return;
    setValue("name", repoNameFromUrl(url), { shouldDirty: false });
  }, [url, nameDirty, setValue]);

  const destination = useCloneDestination(watch("destParent"), slugify(watch("name")), target?.slug ?? null);

  const setDest = (dir: string) =>
    setValue("destParent", dir, { shouldDirty: true, shouldValidate: true });

  const pickDest = async () => {
    if (busy) return;
    if (target) {
      setBrowserOpen(true);
      return;
    }
    try {
      const dir = await BrowseFolder(getSettings().defaultProjectDirectory);
      if (dir) setDest(dir);
    } catch {
      // BrowseFolder is the user's own picker; cancellations are normal.
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    setStopError("");
    if (await destination.recheck()) {
      setFocus("name");
      return;
    }
    const input = cloneInput(values.url);
    try {
      const outcome = await run.start((cloneId) =>
        onCreate({
          name: slugify(values.name),
          url: input.url,
          branch: values.branch || input.branch,
          destParent: values.destParent,
          cloneId,
        }),
      );
      if (outcome === "cancelled") onClose();
      else dismissOffer(input.url);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : String(err ?? "Clone failed");
      setSubmitError(msg);
    }
  });

  const cancelClone = () => {
    run.cancel().catch((err) => {
      const where = target ? ` on ${target.alias}` : "";
      setStopError(`Couldn't stop the clone${where}: ${err instanceof Error ? err.message : String(err)}`);
    });
  };
  const closeOrCancel = busy ? cancelClone : onClose;

  const folderTaken = destination.taken && !busy;

  const textInputProps = { ...modalInputDefaults, disabled: busy } as const;

  const errorText = (msg: string) => (
    <p className={`mt-1 ${modalErrorTextClass}`}>{msg}</p>
  );
  const hintText = (msg: string) => (
    <p className="mt-1 break-words text-[11px] text-[var(--text-muted)]">{msg}</p>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!busy && !browserOpen}
      closeOnEscape={!busy && !browserOpen}
      zIndexClassName="z-[60]"
      contentClassName="max-h-[calc(100vh-2rem)] w-[460px] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
    >
      <form onSubmit={onSubmit} noValidate>
        <div className="flex items-start justify-between">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Clone repository
          </h3>
          <button
            type="button"
            onClick={closeOrCancel}
            disabled={run.cancelling}
            aria-label={busy ? "Cancel clone" : "Close"}
            className="-mr-1 -mt-1 rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <XIcon />
          </button>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
          {target
            ? `Clones a Git repo into a folder on ${target.alias} and adds it as a project there.`
            : "Clones a Git repo into a folder on this machine and adds it as a project."}
        </p>

        {submitError && (
          <div className={`mt-4 ${modalErrorBannerClass}`}>
            Couldn't clone the repository. {submitError}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Repository URL
            </label>
            <input
              autoFocus
              placeholder="https://github.com/owner/repo.git"
              aria-invalid={!!errors.url}
              className={`${modalInputClass} ${errors.url ? modalErrorInputClass : ""}`}
              {...register("url", { onBlur: (e) => cleanUrl(e.target.value) })}
              onPaste={onPasteUrl}
              {...textInputProps}
            />
            {hintText("URL or a whole git clone command. Uses your existing Git credentials.")}
            {errors.url && errorText(errors.url.message ?? "")}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Destination folder
            </label>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <input
                readOnly
                placeholder="Pick a parent folder…"
                aria-invalid={!!errors.destParent}
                className={`${modalInputClass} ${errors.destParent ? modalErrorInputClass : ""}`}
                onClick={pickDest}
                {...register("destParent")}
                {...textInputProps}
              />
              <button
                type="button"
                onClick={pickDest}
                disabled={busy}
                className="shrink-0 rounded-md border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
              >
                Choose…
              </button>
            </div>
            {hintText(
              destination.path
                ? `Clones into ${shortPath(destination.path)}`
                : "The repository goes into a new subfolder here, named after the project.",
            )}
            {errors.destParent && errorText(errors.destParent.message ?? "")}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Project name
            </label>
            <input
              placeholder="my-repo"
              aria-invalid={!!errors.name || folderTaken}
              className={`${modalInputClass} ${errors.name || folderTaken ? modalErrorInputClass : ""}`}
              {...register("name")}
              {...textInputProps}
            />
            {errors.name && errorText(errors.name.message ?? "")}
            {folderTaken && <CloneFolderTaken path={destination.path} />}
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              disabled={busy}
              aria-expanded={showAdvanced}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)] disabled:opacity-40"
            >
              <span
                className={`inline-block transition-transform ${showAdvanced ? "rotate-90" : ""}`}
              >
                ›
              </span>
              Advanced
            </button>
            {showAdvanced && (
              <div className="mt-2">
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Branch{" "}
                  <span className="font-normal text-[var(--text-muted)]">
                    (optional)
                  </span>
                </label>
                <input
                  placeholder="main"
                  className={modalInputClass}
                  {...register("branch")}
                  {...textInputProps}
                />
                {hintText(
                  "Leave blank to use the repository's default branch.",
                )}
              </div>
            )}
          </div>
        </div>

        {busy && (
          <CloneProgressPanel progress={run.progress} host={remoteHost(url)} cancelling={run.cancelling} />
        )}
        {stopError && <p className={`mt-2 ${modalErrorTextClass}`}>{stopError}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={closeOrCancel}
            disabled={run.cancelling}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            {run.cancelling ? "Cancelling…" : "Cancel"}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-40"
          >
            {busy ? cloningLabel(run.progress?.percent) : "Clone repository"}
          </button>
        </div>

        {busy && (
          <p className="mt-2 text-right text-[11px] text-[var(--text-muted)]">
            Cancel stops git and deletes the partial folder.
          </p>
        )}
      </form>
      {target && (
        <RemoteFolderBrowserModal
          open={browserOpen}
          slug={target.slug}
          alias={target.alias}
          title="Choose a destination folder"
          confirmLabel="Use this folder"
          onChoose={(dir) => {
            setDest(dir);
            setBrowserOpen(false);
          }}
          onClose={() => setBrowserOpen(false)}
        />
      )}
    </Modal>
  );
}
