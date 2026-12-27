import { useEffect, useState, type ClipboardEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "./ui/Modal";
import { RemoteFolderBrowserModal } from "./RemoteFolderBrowserModal";
import { CloneFailureNote } from "./CloneFailureNote";
import { CloneFolderTaken } from "./CloneFolderTaken";
import { CheckIcon, XIcon } from "./icons";
import { slugify } from "../slugify";
import { useAppStore } from "../store/app";
import { cloneInput } from "../clone/cloneInput";
import { useCloneOffer } from "../clone/cloneOffer";
import { useCloneRuns } from "../clone/cloneRuns";
import { repoNameFromUrl } from "../clone/gitRemote";
import { clonedProjectName } from "../clone/performClone";
import { impliedCloneUrl, typedClone } from "../clone/typedClone";
import { useCloneDestination } from "../clone/useCloneDestination";
import { BrowseFolder } from "../../bridge/commands";
import { getSettings } from "../store/settings";
import { prefixRoot } from "../peer/markers";
import { shortPath } from "../toolkit";
import { cloneSourceSchema, projectNameSchema } from "../forms/schemas";
import {
  modalErrorInputClass,
  modalErrorTextClass,
  modalInputClass,
  modalInputDefaults,
} from "../forms/styles";

const schema = z.object({
  url: cloneSourceSchema,
  branch: z.string().trim(),
  destParent: z.string().trim().min(1, "Pick a destination folder."),
  name: projectNameSchema,
});

type FormValues = z.infer<typeof schema>;

const DEFAULT_VALUES: FormValues = {
  url: "",
  branch: "",
  destParent: "",
  name: "",
};

export function AddCloneRepoModal() {
  const open = useAppStore((s) => s.cloneModalOpen);
  const onClose = useAppStore((s) => s.closeAddCloneModal);
  const target = useAppStore((s) => s.addProjectTarget);
  const takePrefill = useCloneOffer((s) => s.takePrefill);
  const start = useCloneRuns((s) => s.start);
  const takeFailed = useCloneRuns((s) => s.takeFailed);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [failure, setFailure] = useState<{ url: string; error: string } | null>(null);
  const [browserOpen, setBrowserOpen] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    setError,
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
    setFailure(null);
    setBrowserOpen(false);
  }, [open, reset]);

  useEffect(() => {
    if (!open || target) return; // a local default dir is meaningless on a peer
    const dir = getSettings().defaultProjectDirectory;
    if (dir) setValue("destParent", dir, { shouldDirty: false, shouldValidate: true });
  }, [open, target, setValue]);

  // A clone that failed after the dialog closed comes back as it was filled in.
  const failed = useCloneRuns((s) => s.failed);
  useEffect(() => {
    if (!open || !failed) return;
    const { request, error } = failed;
    takeFailed();
    reset(DEFAULT_VALUES);
    setValue("url", request.url);
    setValue("branch", request.branch);
    setValue("destParent", request.destParent);
    setValue("name", request.name, { shouldDirty: request.name !== repoNameFromUrl(request.url) });
    setShowAdvanced(!!request.branch);
    setFailure({ url: request.url, error });
  }, [open, failed, takeFailed, reset, setValue]);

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

  const typedUrl = watch("url");
  const url = typedClone(typedUrl).url;
  const implied = impliedCloneUrl(typedUrl);
  const nameDirty = !!dirtyFields.name;
  useEffect(() => {
    if (nameDirty) return;
    setValue("name", repoNameFromUrl(url), { shouldDirty: false });
  }, [url, nameDirty, setValue]);

  const destParent = watch("destParent");
  const destination = useCloneDestination(destParent, slugify(watch("name")), target?.slug ?? null);

  const setDest = (dir: string) =>
    setValue("destParent", dir, { shouldDirty: true, shouldValidate: true });

  const pickDest = async () => {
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
    if (await destination.recheck()) {
      setFocus("name");
      return;
    }
    const input = typedClone(values.url);
    const request = {
      name: slugify(values.name),
      url: input.url,
      branch: values.branch || input.branch,
      destParent: values.destParent,
      target,
    };
    const project = clonedProjectName(request);
    if (useCloneRuns.getState().runs.some((run) => clonedProjectName(run.request) === project)) {
      setError("name", { message: `${request.name} is already being cloned.` });
      return;
    }
    if (useAppStore.getState().projects.some((p) => p.name === project)) {
      setError("name", { message: `You already have a project called ${request.name}.` });
      return;
    }
    onClose();
    void start(request);
  });

  const useSshAddress = (address: string) => {
    setValue("url", address, { shouldDirty: true, shouldValidate: true });
    void onSubmit();
  };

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
      closeOnBackdrop={!browserOpen}
      closeOnEscape={!browserOpen}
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
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <XIcon />
          </button>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
          {target
            ? `Clones a Git repo into a folder on ${target.alias} and adds it as a project there.`
            : "Clones a Git repo into a folder on this machine and adds it as a project."}
        </p>

        {failure && (
          <CloneFailureNote
            key={failure.url}
            error={failure.error}
            url={failure.url}
            cwd={target ? prefixRoot(target.slug, destParent) : destParent}
            onThisComputer={!target}
            onUseSsh={useSshAddress}
          />
        )}

        <div className="mt-4 grid grid-cols-1 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Repository{" "}
              <span className="font-normal text-[var(--text-muted)]">URL, owner/repo or a git clone command</span>
            </label>
            <input
              autoFocus
              placeholder="https://github.com/owner/repo.git"
              aria-invalid={!!errors.url}
              className={`${modalInputClass} ${errors.url ? modalErrorInputClass : ""}`}
              {...register("url", { onBlur: (e) => cleanUrl(e.target.value) })}
              onPaste={onPasteUrl}
              {...modalInputDefaults}
            />
            {errors.url ? (
              errorText(errors.url.message ?? "")
            ) : implied ? (
              <p className="mt-1 flex min-w-0 gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <span className="flex h-[1lh] shrink-0 items-center text-[var(--accent-green-text)]">
                  <CheckIcon />
                </span>
                <span className="min-w-0 break-all">Clones {implied}</span>
              </p>
            ) : (
              hintText("Uses your existing Git credentials.")
            )}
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
                {...modalInputDefaults}
              />
              <button
                type="button"
                onClick={pickDest}
                className="shrink-0 rounded-md border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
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
              aria-invalid={!!errors.name || destination.taken}
              className={`${modalInputClass} ${errors.name || destination.taken ? modalErrorInputClass : ""}`}
              {...register("name")}
              {...modalInputDefaults}
            />
            {errors.name && errorText(errors.name.message ?? "")}
            {destination.taken && <CloneFolderTaken path={destination.path} />}
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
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
                  {...modalInputDefaults}
                />
                {hintText(
                  "Leave blank to use the repository's default branch.",
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90"
          >
            Clone repository
          </button>
        </div>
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
