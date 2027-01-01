import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "../../notifications/toast";
import {
  appendService,
  renameService,
  replaceService,
  type ServicePatch,
} from "../../serviceConfig";
import { ENV_PASTE_HINT, parseEnvLines, withPastedEnv } from "../../envPaste";
import { computeDesiredKey } from "../../forms/keys";
import { portInputSchema, slugifiedNameSchema } from "../../forms/schemas";
import { modalInputDefaults } from "../../forms/styles";
import { useDiscardGuard } from "../../hooks/useDiscardGuard";
import type { ProfileInfo, ServiceInfo } from "../../types";
import { ChevronDownIcon, ChevronRightIcon, PlusIcon, TrashIcon, XIcon } from "../icons";
import { Modal } from "../ui/Modal";
import { isExplicitPolicy, toPickerValue } from "./PortConflictPicker";
import { ServiceField } from "./ServiceField";
import { ServicePortField } from "./ServicePortField";
import { isServiceLive, noticeServiceUpdated } from "../../serviceUpdateNotice";
import { EnvValueField } from "../env-secret/EnvValueField";
import { DependsOnPicker } from "./DependsOnPicker";
import { ReadyPicker } from "./ReadyPicker";
import { RestartOnCrashSwitch } from "./RestartOnCrashSwitch";
import {
  EMPTY_READY,
  readyDraftError,
  readyDraftFrom,
  readyPayload,
  type ReadyDraft,
} from "../../serviceReady";
import { profilesWith, setServiceProfiles, withServiceIn } from "../../serviceProfiles";
import { StartMenuPreview } from "./StartMenuPreview";
import { StartsWithField } from "./StartsWithField";
import { OS_CMDS, OsCommandFields, type OsCmdKey } from "./OsCommandFields";

const FALLBACK_KEY = "new-service";

const inputClass =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-4 py-3 text-[14px] text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-primary)]";

const textareaClass =
  "w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-4 py-3 font-mono text-[13px] leading-relaxed text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-primary)]";

const envInputClass =
  "rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2 font-mono text-[12px] text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-primary)]";

const envEntrySchema = z.object({
  key: z.string(),
  value: z.string(),
});

interface ServiceFormProps {
  open: boolean;
  projectName: string;
  // All current services in the project — used to render a realistic preview
  // and to avoid YAML key collisions on create.
  services: ServiceInfo[];
  profiles: ProfileInfo[];
  // The profile Start runs, which a new service is put in, or "" when it runs
  // every service.
  startProfile: string;
  // When set, the form runs in edit mode: prefill from this service and patch
  // its YAML key in place. Renames are applied first when the name changes.
  editing?: ServiceInfo | null;
  // The placeholder a new service is saved over, so its name is free to take.
  replaces?: string;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
  // Click on a non-draft preview row swaps the modal to that entry. Profile
  // clicks cross-route to the ProfileForm; service clicks switch the service
  // being edited.
  onPickService?: (service: ServiceInfo) => void;
  onPickProfile?: (profile: ProfileInfo) => void;
}

function envFromRecord(env?: Record<string, string>): EnvDraft[] {
  if (!env) return [];
  return Object.entries(env).map(([key, value]) => ({ key, value }));
}

function envToRecord(envs: EnvDraft[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { key, value } of envs) {
    const trimmed = key.trim();
    if (trimmed) out[trimmed] = value;
  }
  return out;
}

function parsePort(raw: string): { value: number; valid: boolean } {
  const trimmed = raw.trim();
  if (trimmed === "") return { value: 0, valid: true };
  const value = Number.parseInt(trimmed, 10);
  const valid = Number.isFinite(value) && value >= 1 && value <= 65535;
  return { value, valid };
}

interface ServiceDraft {
  trimmedName: string;
  trimmedCmd: string;
  osCmds?: Partial<Record<OsCmdKey, string>>;
  trimmedCwd: string;
  port: number;
  portConflict: string;
  envObj: Record<string, string>;
  dependsOn: string[];
  ready: unknown;
  // The `restart:` to write, when the switch was moved.
  restart?: "on-crash" | "never";
}

interface EnvDraft {
  key: string;
  value: string;
}

interface FormValues {
  name: string;
  cmd: string;
  cmdMacos: string;
  cmdLinux: string;
  cmdWindows: string;
  cwd: string;
  port: string;
  portConflict: string;
  env: EnvDraft[];
  dependsOn: string[];
  ready: ReadyDraft;
  restart: boolean;
  // The profiles it starts with.
  profiles: string[];
}

const DEFAULT_VALUES: FormValues = {
  name: "",
  cmd: "",
  cmdMacos: "",
  cmdLinux: "",
  cmdWindows: "",
  cwd: "",
  port: "",
  portConflict: "",
  env: [],
  dependsOn: [],
  ready: EMPTY_READY,
  restart: false,
  profiles: [],
};

// Written only when the switch was moved: turning it off says so in this file,
// as a lower one can still have it on.
function restartPayload(on: boolean, was: boolean): ServiceDraft["restart"] {
  if (on === was) return undefined;
  return on ? "on-crash" : "never";
}

function buildPayload(draft: ServiceDraft): Record<string, unknown> {
  const payload: Record<string, unknown> = { cmd: draft.trimmedCmd };
  for (const { key } of OS_CMDS) {
    const cmd = draft.osCmds?.[key]?.trim();
    if (cmd) payload[key] = cmd;
  }
  if (draft.trimmedCwd) payload.cwd = draft.trimmedCwd;
  if (draft.port > 0) payload.port = draft.port;
  if (isExplicitPolicy(draft.portConflict)) {
    payload.portConflict = draft.portConflict;
  }
  if (Object.keys(draft.envObj).length > 0) payload.env = draft.envObj;
  if (draft.dependsOn.length > 0) payload.dependsOn = draft.dependsOn;
  if (draft.ready !== undefined) payload.ready = draft.ready;
  if (draft.restart) payload.restart = draft.restart;
  return payload;
}

// `keepReady` leaves a `ready:` the app couldn't read alone while the form
// shows none, rather than deleting what the user wrote by hand.
function buildPatch(payload: Record<string, unknown>, keepReady: boolean): ServicePatch {
  // Explicitly remove fields the user cleared so stale values don't linger
  // from the previous YAML.
  const remove: string[] = ["cmd_macos", "cmd_linux", "cmd_windows"];
  const fields = ["cwd", "port", "portConflict", "env", "dependsOn", "depends_on", "ready", ...OS_CMDS.map((o) => o.key)];
  for (const field of fields) {
    if (payload[field] === undefined && !(field === "ready" && keepReady)) remove.push(field);
  }
  return { set: payload, remove };
}

export function ServiceForm({
  open,
  projectName,
  services,
  profiles,
  startProfile,
  editing,
  replaces,
  onClose,
  onSaved,
  onDelete,
  onPickService,
  onPickProfile,
}: ServiceFormProps) {
  const isEditing = Boolean(editing);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const schema = useMemo(() => {
    const otherKeys = services
      .filter((s) => s.name !== (editing?.name ?? replaces))
      .map((s) => s.name);
    return z.object({
      name: slugifiedNameSchema({
        emptyMessage: "Name is required",
        entity: "service",
        editingName: editing?.name ?? null,
        otherNames: otherKeys,
      }),
      cmd: z.string().trim().min(1, "Command is required"),
      cmdMacos: z.string(),
      cmdLinux: z.string(),
      cmdWindows: z.string(),
      cwd: z.string().trim(),
      port: portInputSchema,
      portConflict: z.string(),
      env: z.array(envEntrySchema),
      dependsOn: z.array(z.string()),
      ready: z.object({
        kind: z.enum(["", "port", "url", "log"]),
        value: z.string(),
        timeout: z.string(),
      }),
      restart: z.boolean(),
      profiles: z.array(z.string()),
    }).superRefine((values, ctx) => {
      const port = parsePort(values.port);
      const error = readyDraftError(values.ready, port.valid ? port.value : 0);
      if (error) ctx.addIssue({ code: "custom", path: ["ready"], message: error });
    });
  }, [services, editing, replaces]);

  const {
    control,
    register,
    handleSubmit,
    watch,
    reset,
    trigger,
    setFocus,
    setValue,
    formState: { errors, isValid, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
    mode: "onChange",
  });

  const {
    fields: envFields,
    append: envAppend,
    remove: envRemove,
    replace: envReplace,
  } = useFieldArray({ control, name: "env" });

  // Read as the form opens: a list refresh must not clear what was typed.
  const openedWith = useRef({ profiles, startProfile });
  openedWith.current = { profiles, startProfile };

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const portConflict = toPickerValue(editing.portConflict);
      const port = editing.configPort ?? editing.port;
      reset({
        name: editing.name,
        cmd: editing.configCmd ?? editing.cmd,
        cmdMacos: editing.cmdMacos ?? "",
        cmdLinux: editing.cmdLinux ?? "",
        cmdWindows: editing.cmdWindows ?? "",
        cwd: editing.cwd ?? "",
        port: port > 0 ? String(port) : "",
        portConflict,
        env: envFromRecord(editing.env),
        dependsOn: editing.dependsOn ?? [],
        ready: readyDraftFrom(editing.ready),
        restart: editing.restart ?? false,
        profiles: profilesWith(openedWith.current.profiles, editing.name),
      });
      // Auto-expand Advanced when any optional field is already set, so the
      // user can see existing values without hunting for the disclosure.
      setAdvancedOpen(
        Boolean(editing.cwd) ||
          Object.keys(editing.env ?? {}).length > 0 ||
          (editing.dependsOn ?? []).length > 0 ||
          Boolean(editing.ready) ||
          Boolean(editing.restart),
      );
    } else {
      const start = openedWith.current.startProfile;
      reset({ ...DEFAULT_VALUES, profiles: start ? [start] : [] });
      setAdvancedOpen(false);
    }
    setSaving(false);
    const t = setTimeout(() => {
      setFocus("name");
      void trigger();
    }, 50);
    return () => clearTimeout(t);
  }, [open, editing, reset, setFocus, trigger]);

  const watchedName = watch("name");
  const watchedCmd = watch("cmd");
  const watchedCwd = watch("cwd");
  const watchedPort = watch("port");
  const watchedPortConflict = watch("portConflict");
  const watchedEnv = watch("env");
  const watchedDependsOn = watch("dependsOn");
  const watchedReady = watch("ready");
  const watchedRestart = watch("restart");
  const watchedProfiles = watch("profiles");

  const pasteEnv = (e: ClipboardEvent, at: number) => {
    const pasted = parseEnvLines(e.clipboardData.getData("text"));
    if (pasted.length === 0) return;
    e.preventDefault();
    const rows = withPastedEnv(watchedEnv.map(({ key, value }) => [key, value]), at, pasted);
    envReplace(rows.map(([key, value]) => ({ key, value })));
  };

  const otherServices = useMemo(
    () => services.filter((s) => s.name !== (editing?.name ?? replaces)),
    [services, editing, replaces],
  );
  const otherServiceNames = useMemo(() => otherServices.map((s) => s.name), [otherServices]);

  const dependents = useMemo(
    () =>
      editing
        ? services.filter((s) => s.dependsOn?.includes(editing.name)).map((s) => s.name)
        : [],
    [services, editing],
  );

  const trimmedName = watchedName.trim();
  const trimmedCmd = watchedCmd.trim();
  const trimmedCwd = watchedCwd.trim();
  const { value: portValue, valid: portValid } = parsePort(watchedPort);

  const desiredKey = useMemo(
    () =>
      computeDesiredKey({
        rawName: trimmedName,
        editingName: editing?.name ?? null,
        existingNames: otherServiceNames,
        fallback: FALLBACK_KEY,
      }),
    [editing, otherServiceNames, trimmedName],
  );

  const draft = useMemo<ServiceDraft>(
    () => ({
      trimmedName,
      trimmedCmd,
      trimmedCwd,
      port: portValid ? portValue : 0,
      portConflict: watchedPortConflict,
      envObj: envToRecord(watchedEnv),
      dependsOn: watchedDependsOn,
      ready: readyPayload(watchedReady),
    }),
    [trimmedName, trimmedCmd, trimmedCwd, portValid, portValue, watchedPortConflict, watchedEnv, watchedDependsOn, watchedReady],
  );

  const previewServiceEntries = useMemo(() => {
    const draftService: ServiceInfo = {
      name: desiredKey,
      cmd: draft.trimmedCmd,
      cwd: draft.trimmedCwd,
      port: draft.port,
    };
    const list = [...otherServices, draftService];
    list.sort((a, b) => a.name.localeCompare(b.name));
    return list.map((s) => ({ service: s, isDraft: s === draftService }));
  }, [otherServices, desiredKey, draft]);

  const previewProfileEntries = useMemo(
    () =>
      withServiceIn(profiles, desiredKey, watchedProfiles, editing?.name ?? replaces).map((profile) => ({
        profile,
        isDraft: false,
      })),
    [profiles, desiredKey, watchedProfiles, editing, replaces],
  );

  const errorHint =
    errors.name?.message ||
    errors.cmd?.message ||
    errors.port?.message ||
    errors.ready?.message ||
    "";

  const canSave = isValid && !saving;

  const onSubmit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      const portInfo = parsePort(values.port);
      const submitDraft: ServiceDraft = {
        trimmedName: values.name.trim(),
        trimmedCmd: values.cmd.trim(),
        osCmds: { cmdMacos: values.cmdMacos, cmdLinux: values.cmdLinux, cmdWindows: values.cmdWindows },
        trimmedCwd: values.cwd.trim(),
        port: portInfo.valid ? portInfo.value : 0,
        portConflict: values.portConflict,
        envObj: envToRecord(values.env),
        dependsOn: values.dependsOn.filter((n) => otherServiceNames.includes(n)),
        ready: readyPayload(values.ready),
        restart: restartPayload(values.restart, editing?.restart ?? false),
      };
      const targetKey = computeDesiredKey({
        rawName: submitDraft.trimmedName,
        editingName: editing?.name ?? null,
        existingNames: otherServiceNames,
        fallback: FALLBACK_KEY,
      });
      const payload = buildPayload(submitDraft);
      if (editing) {
        const wasLive = isServiceLive(projectName, editing.name);
        await renameService(projectName, editing.name, targetKey);
        const keepReady = editing.ready?.kind === "invalid" && values.ready.kind === "";
        await replaceService(projectName, targetKey, buildPatch(payload, keepReady));
        await setServiceProfiles(projectName, targetKey, values.profiles);
        void noticeServiceUpdated(projectName, editing, targetKey, wasLive);
      } else {
        if (replaces) {
          await renameService(projectName, replaces, targetKey);
          await replaceService(projectName, targetKey, buildPatch(payload, false));
        } else {
          await appendService(projectName, targetKey, payload);
        }
        await setServiceProfiles(projectName, targetKey, values.profiles);
        toast.success("Service created");
      }
      onSaved();
      onClose();
    } catch (err) {
      const fallback = editing
        ? "Could not update service"
        : "Could not create service";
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
    noun: "service",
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
            className="flex max-h-[88vh] w-[min(880px,calc(100vw-32px))] flex-col"
            onKeyDown={onKeyDown}
          >
            <header className="flex items-start justify-between gap-4 px-8 pb-6 pt-7">
              <div className="min-w-0 flex-1">
                <h2 className="text-[22px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
                  {isEditing ? "Edit service" : "Add service"}
                </h2>
                <p className="mt-2 max-w-[560px] text-[13px] leading-5 text-[var(--text-secondary)]">
                  Services are long-running processes started with the project — dev servers,
                  workers, databases.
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
                  <ServiceField label="Name" hint="Lowercase letters, digits, dashes.">
                    <input
                      placeholder="api"
                      className={inputClass}
                      {...modalInputDefaults}
                      {...register("name")}
                    />
                  </ServiceField>

                  <ServiceField label="Command" hint="What you would type in a terminal to start it.">
                    <textarea
                      placeholder="npm run dev"
                      rows={2}
                      className={textareaClass}
                      {...modalInputDefaults}
                      {...register("cmd")}
                    />
                  </ServiceField>

                  <OsCommandFields
                    key={`${open}:${editing?.name ?? ""}`}
                    values={{
                      cmdMacos: watch("cmdMacos"),
                      cmdLinux: watch("cmdLinux"),
                      cmdWindows: watch("cmdWindows"),
                    }}
                    field={(key) => register(key)}
                    onClear={(key) => setValue(key, "", { shouldDirty: true, shouldValidate: true })}
                    textareaClass={textareaClass}
                  />

                  <ServicePortField
                    projectName={projectName}
                    others={otherServices}
                    editing={editing}
                    typed={watchedPort}
                    port={portValid ? portValue : 0}
                    invalid={Boolean(errors.port)}
                    field={register("port")}
                    onUsePort={(port) =>
                      setValue("port", String(port), { shouldDirty: true, shouldValidate: true })
                    }
                    portConflict={watchedPortConflict}
                    onPortConflict={(value) => setValue("portConflict", value, { shouldDirty: true })}
                    inputClass={inputClass}
                  />

                  <StartsWithField
                    profiles={profiles}
                    startProfile={startProfile}
                    value={watchedProfiles}
                    onChange={(next) => setValue("profiles", next, { shouldDirty: true })}
                  />

                  <AdvancedSection
                    open={advancedOpen}
                    onToggle={() => setAdvancedOpen((v) => !v)}
                  >
                    <ServiceField
                      label="Working directory"
                      hint="Relative to project root or absolute."
                    >
                      <input
                        placeholder="apps/api"
                        className={inputClass}
                        {...modalInputDefaults}
                        {...register("cwd")}
                      />
                    </ServiceField>

                    <ServiceField
                      label="Depends on"
                      hint="These services start first, in order, and turn on automatically with this one."
                    >
                      <DependsOnPicker
                        options={otherServiceNames}
                        value={watchedDependsOn}
                        onChange={(next) =>
                          setValue("dependsOn", next, { shouldDirty: true })
                        }
                      />
                    </ServiceField>

                    <ReadyPicker
                      value={watchedReady}
                      onChange={(next) =>
                        setValue("ready", next, { shouldDirty: true, shouldValidate: true })
                      }
                      servicePort={portValid ? portValue : 0}
                      dependents={dependents}
                    />

                    <RestartOnCrashSwitch
                      value={watchedRestart}
                      onChange={(next) => setValue("restart", next, { shouldDirty: true })}
                    />

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[13px] font-medium text-[var(--text-primary)]">
                          Environment variables
                        </span>
                        <button
                          type="button"
                          onClick={() => envAppend({ key: "", value: "" })}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <PlusIcon /> Add
                        </button>
                      </div>
                      {envFields.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-3 text-[12px] text-[var(--text-muted)]">
                          No env vars set. Click <span className="font-medium">Add</span> to define one.{" "}
                          {ENV_PASTE_HINT}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {envFields.map((field, idx) => (
                            <div key={field.id} className="flex items-start gap-2">
                              <input
                                placeholder="KEY"
                                className={`${envInputClass} w-[40%]`}
                                {...modalInputDefaults}
                                {...register(`env.${idx}.key` as const)}
                                onPaste={(e) => pasteEnv(e, idx)}
                              />
                              <EnvValueField
                                projectName={projectName}
                                name={watchedEnv[idx]?.key ?? ""}
                                value={watchedEnv[idx]?.value ?? ""}
                                onChange={(next) => setValue(`env.${idx}.value`, next, { shouldDirty: true })}
                                inputClassName={envInputClass}
                              />
                              <button
                                type="button"
                                onClick={() => envRemove(idx)}
                                aria-label="Remove variable"
                                className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                              >
                                <TrashIcon />
                              </button>
                            </div>
                          ))}
                          <p className="text-[12px] text-[var(--text-muted)]">{ENV_PASTE_HINT}</p>
                        </div>
                      )}
                    </div>
                  </AdvancedSection>
                </div>
              </div>

              <StartMenuPreview
                services={previewServiceEntries}
                profiles={previewProfileEntries}
                onPickService={onPickService}
                onPickProfile={onPickProfile && ((shown) => onPickProfile(profiles.find((p) => p.name === shown.name) ?? shown))}
              />
            </div>

            <footer className="flex items-center gap-3 border-t border-[var(--border)] px-8 py-4">
              {isEditing && onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--accent-red)] transition-colors hover:bg-[var(--accent-red)]/10"
                >
                  Delete service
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
                  {saving ? "Saving..." : isEditing ? "Save changes" : "Add service"}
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

function AdvancedSection({
  open,
  onToggle,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-[var(--border)] pt-5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
      >
        {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
        Advanced
      </button>
      {open && <div className="mt-4 space-y-5">{children}</div>}
    </div>
  );
}
