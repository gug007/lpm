import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "../../notifications/toast";
import { appendProfile, renameProfile, replaceProfile } from "../../profileConfig";
import { computeDesiredKey } from "../../forms/keys";
import { slugifiedNameSchema } from "../../forms/schemas";
import { useDiscardGuard } from "../../hooks/useDiscardGuard";
import type { ProfileInfo, ServiceInfo } from "../../types";
import { CheckIcon, XIcon } from "../icons";
import { Modal } from "../ui/Modal";
import { StartMenuPreview } from "./StartMenuPreview";

const FALLBACK_KEY = "new-profile";

const inputClass =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-4 py-3 text-[14px] text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-primary)]";

interface ProfileFormProps {
  open: boolean;
  projectName: string;
  services: ServiceInfo[];
  // All current profiles — used to render a realistic preview and to avoid
  // YAML key collisions on create.
  profiles: ProfileInfo[];
  editing?: ProfileInfo | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
  // Click on a non-draft preview row swaps the modal to that entry. Service
  // clicks cross-route to the ServiceForm; profile clicks switch the profile
  // being edited.
  onPickService?: (service: ServiceInfo) => void;
  onPickProfile?: (profile: ProfileInfo) => void;
}

interface FormValues {
  name: string;
  services: string[];
}

const DEFAULT_VALUES: FormValues = { name: "", services: [] };

export function ProfileForm({
  open,
  projectName,
  services,
  profiles,
  editing,
  onClose,
  onSaved,
  onDelete,
  onPickService,
  onPickProfile,
}: ProfileFormProps) {
  const isEditing = Boolean(editing);
  const [saving, setSaving] = useState(false);

  const schema = useMemo(() => {
    const otherKeys = profiles
      .filter((p) => !editing || p.name !== editing.name)
      .map((p) => p.name);
    return z.object({
      name: slugifiedNameSchema({
        emptyMessage: "Name is required",
        entity: "profile",
        editingName: editing?.name ?? null,
        otherNames: otherKeys,
      }),
      services: z.array(z.string()).min(1, "Pick at least one service"),
    });
  }, [profiles, editing]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    reset,
    trigger,
    setFocus,
    formState: { errors, isValid, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
    mode: "onChange",
  });

  useEffect(() => {
    if (!open) return;
    if (editing) {
      reset({ name: editing.name, services: [...editing.services] });
    } else {
      reset(DEFAULT_VALUES);
    }
    setSaving(false);
    const t = setTimeout(() => {
      setFocus("name");
      void trigger();
    }, 50);
    return () => clearTimeout(t);
  }, [open, editing, reset, setFocus, trigger]);

  const watchedName = watch("name");
  const watchedServices = watch("services");
  const pickedSet = useMemo(
    () => new Set(watchedServices),
    [watchedServices],
  );

  const trimmedName = watchedName.trim();

  const desiredKey = useMemo(
    () =>
      computeDesiredKey({
        rawName: trimmedName,
        editingName: editing?.name ?? null,
        existingNames: profiles.map((p) => p.name),
        fallback: FALLBACK_KEY,
      }),
    [editing, profiles, trimmedName],
  );

  // Preserve service order for stable YAML diffs: emit picked services in
  // the same order they appear in the project's service list.
  const orderedPicked = useMemo(
    () => services.map((s) => s.name).filter((n) => pickedSet.has(n)),
    [services, pickedSet],
  );

  const previewProfileEntries = useMemo(() => {
    const others = profiles.filter((p) => !editing || p.name !== editing.name);
    const draft: ProfileInfo = { name: desiredKey, services: orderedPicked };
    const list = [...others, draft];
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list.map((p) => ({ profile: p, isDraft: p === draft }));
  }, [profiles, editing, desiredKey, orderedPicked]);

  const previewServiceEntries = useMemo(
    () => services.map((s) => ({ service: s, isDraft: false })),
    [services],
  );

  const errorHint =
    errors.name?.message || errors.services?.message || "";
  const canSave = isValid && !saving;

  const toggle = (svcName: string) => {
    const current = new Set(getValues("services"));
    if (current.has(svcName)) current.delete(svcName);
    else current.add(svcName);
    const ordered = services.map((s) => s.name).filter((n) => current.has(n));
    setValue("services", ordered, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const onSubmit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const targetKey = computeDesiredKey({
        rawName: values.name,
        editingName: editing?.name ?? null,
        existingNames: profiles.map((p) => p.name),
        fallback: FALLBACK_KEY,
      });
      const orderedServices = services
        .map((s) => s.name)
        .filter((n) => values.services.includes(n));
      if (editing) {
        await renameProfile(projectName, editing.name, targetKey);
        await replaceProfile(projectName, targetKey, orderedServices);
        toast.success("Profile updated");
      } else {
        await appendProfile(projectName, targetKey, orderedServices);
        toast.success("Profile created");
      }
      onSaved();
      onClose();
    } catch (err) {
      const fallback = editing
        ? "Could not update profile"
        : "Could not create profile";
      toast.error(err instanceof Error ? err.message : fallback);
    } finally {
      setSaving(false);
    }
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void onSubmit();
    }
  };

  const { requestClose, guardOpen, dialog } = useDiscardGuard({
    open,
    name: editing?.name ?? null,
    noun: "profile",
    isDirty: () => isDirty,
    blocked: () => (isValid ? null : errorHint || "Check the fields marked in red"),
    saving,
    onClose,
    onSave: () => void onSubmit(),
  });

  return (
    <>
      <Modal
        open={open}
        onClose={requestClose}
        closeOnEscape={!guardOpen}
        closeOnBackdrop={!guardOpen}
        backdropClassName="bg-black/50 backdrop-blur-sm"
        contentClassName="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      >
        <form onSubmit={onSubmit} noValidate>
          <div
            className="flex max-h-[88vh] w-[min(800px,calc(100vw-32px))] flex-col"
            onKeyDown={onKeyDown}
          >
            <header className="flex items-start justify-between gap-4 px-8 pb-6 pt-7">
              <div className="min-w-0 flex-1">
                <h2 className="text-[22px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
                  {isEditing ? "Edit profile" : "Add profile"}
                </h2>
                <p className="mt-2 max-w-[520px] text-[13px] leading-5 text-[var(--text-secondary)]">
                  A profile is a named bundle of services to start together — for example, a
                  minimal "frontend-only" set for design work.
                </p>
              </div>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close"
                className="-mr-2 -mt-2 rounded-xl p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <XIcon />
              </button>
            </header>

            <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--border)] lg:flex-row">
              <div className="min-h-0 flex-1 overflow-y-auto px-8 py-6">
                <div className="space-y-5">
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-primary)]">
                      Name
                    </span>
                    <input
                      placeholder="frontend-only"
                      className={inputClass}
                      {...register("name")}
                    />
                    <span className="mt-1.5 block text-[11px] text-[var(--text-muted)]">
                      Click this name in the start menu to launch the bundle.
                    </span>
                  </label>

                  <ServiceChecklist
                    services={services}
                    picked={pickedSet}
                    onToggle={toggle}
                  />
                </div>
              </div>

              <StartMenuPreview
                services={previewServiceEntries}
                profiles={previewProfileEntries}
                asideWidthClass="lg:w-[320px]"
                onPickService={onPickService}
                onPickProfile={onPickProfile}
              />
            </div>

            <footer className="flex items-center gap-3 border-t border-[var(--border)] px-8 py-4">
              {isEditing && onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--accent-red)] transition-colors hover:bg-[var(--accent-red)]/10"
                >
                  Delete profile
                </button>
              )}
              <div className="ml-auto flex items-center gap-3">
                {!canSave && errorHint && (
                  <span className="hidden text-[12px] text-[var(--text-muted)] sm:inline">
                    {errorHint}
                  </span>
                )}
                <button
                  type="button"
                  onClick={requestClose}
                  className="rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canSave}
                  className="rounded-xl bg-[var(--text-primary)] px-5 py-2.5 text-[13px] font-semibold text-[var(--bg-primary)] shadow-sm transition hover:opacity-90 disabled:opacity-40 disabled:shadow-none"
                >
                  {saving ? "Saving..." : isEditing ? "Save changes" : "Add profile"}
                </button>
              </div>
            </footer>
          </div>
        </form>
      </Modal>
      {dialog}
    </>
  );
}

function ServiceChecklist({
  services,
  picked,
  onToggle,
}: {
  services: ServiceInfo[];
  picked: Set<string>;
  onToggle: (name: string) => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-[var(--text-primary)]">Services</span>
        <span className="text-[11px] text-[var(--text-muted)]">
          {picked.size} of {services.length} selected
        </span>
      </div>
      {services.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-3 text-[12px] text-[var(--text-muted)]">
          No services in this project yet. Add one first, then come back.
        </div>
      ) : (
        <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] p-2">
          {services.map((service) => (
            <ServiceChecklistRow
              key={service.name}
              service={service}
              checked={picked.has(service.name)}
              onClick={() => onToggle(service.name)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ServiceChecklistRow({
  service,
  checked,
  onClick,
}: {
  service: ServiceInfo;
  checked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)] ${
        checked
          ? "bg-[var(--bg-primary)] text-[var(--text-primary)]"
          : "text-[var(--text-secondary)]"
      }`}
    >
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
          checked
            ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-primary)]"
            : "border-[var(--border)]"
        }`}
      >
        {checked && <CheckIcon />}
      </span>
      <span className="flex-1 truncate font-mono">{service.name}</span>
      {service.port > 0 && (
        <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
          :{service.port}
        </span>
      )}
    </button>
  );
}
