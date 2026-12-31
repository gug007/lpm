import { useEffect, useState } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import type { SshProjectForm } from "../../forms/sshProject";
import type { SshFault } from "../../hooks/useSshCheck";
import { modalErrorInputClass, modalInputClass, modalInputDefaults } from "../../forms/styles";
import { BrowseServerButton } from "./BrowseServerButton";
import { FormField } from "./FormField";
import type { useSshHostLine } from "./useSshHostLine";

// The red stays while the caret is put into the field to fix.
const inputClass = (invalid: boolean) =>
  `${modalInputClass} ${invalid ? `${modalErrorInputClass} focus:border-[var(--accent-red-text)]!` : ""}`;

// Everything typed about an SSH project: the server, the folder on it and the
// project's name.
export function SshProjectFields({
  form,
  busy,
  focus,
  hostLine,
  marked,
  nameHint,
  onNameTyped,
  onNameLeft,
  onBrowse,
}: {
  form: UseFormReturn<SshProjectForm>;
  busy: boolean;
  focus: "host" | "user" | "dir";
  hostLine: ReturnType<typeof useSshHostLine>;
  // The field a refused connection points at; the reason stands above the form.
  marked: SshFault["field"] | null;
  nameHint: string | null;
  onNameTyped: () => void;
  onNameLeft: (value: string) => void;
  onBrowse: () => void;
}) {
  const {
    control,
    register,
    watch,
    formState: { errors },
  } = form;
  const input = { ...modalInputDefaults, disabled: busy } as const;
  const host = watch("host").trim();
  const hostField = register("host");
  const from = hostLine.lineFor(host);
  const wrong = (field: "host" | "user" | "port" | "key" | "dir") => !!errors[field] || marked === field;
  const nameField = register("name", { onChange: onNameTyped });
  // Where the form opens; a field mounted later must not take the caret back.
  const [first] = useState(focus);

  // The last field: in a short window what is wrong with it is below the edge.
  const nameError = errors.name?.message;
  useEffect(() => {
    if (nameError) document.getElementById("ssh-name-note")?.scrollIntoView?.({ block: "nearest" });
  }, [nameError]);

  return (
    <>
      <FormField id="ssh-host" label="Host" wide error={errors.host?.message} note={from && `From “${from}”`}>
        <input
          id="ssh-host"
          autoFocus={first === "host"}
          placeholder="example.com or 10.0.0.5"
          aria-invalid={wrong("host")}
          aria-describedby="ssh-host-note"
          className={inputClass(wrong("host"))}
          {...hostField}
          {...input}
          onPaste={hostLine.onPaste}
          onBlur={(e) => {
            if (!hostLine.settle()) void hostField.onBlur(e);
          }}
        />
      </FormField>

      <FormField id="ssh-user" label="User" error={errors.user?.message}>
        <input
          id="ssh-user"
          autoFocus={first === "user"}
          placeholder="root"
          aria-invalid={wrong("user")}
          className={inputClass(wrong("user"))}
          {...register("user")}
          {...input}
        />
      </FormField>

      <FormField id="ssh-port" label="Port" error={errors.port?.message}>
        <Controller
          control={control}
          name="port"
          render={({ field }) => (
            <input
              id="ssh-port"
              ref={field.ref}
              name={field.name}
              value={field.value}
              onBlur={field.onBlur}
              onChange={(e) => field.onChange(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="22"
              inputMode="numeric"
              aria-invalid={wrong("port")}
              className={inputClass(wrong("port"))}
              disabled={busy}
            />
          )}
        />
      </FormField>

      <FormField
        id="ssh-key"
        label="Identity file"
        optional
        wide
        note="Leave blank to use ssh-agent or your ~/.ssh/config defaults."
      >
        <input
          id="ssh-key"
          placeholder="~/.ssh/id_ed25519"
          aria-invalid={wrong("key")}
          aria-describedby="ssh-key-note"
          className={inputClass(wrong("key"))}
          {...register("key")}
          {...input}
        />
      </FormField>

      <FormField
        id="ssh-dir"
        label="Project folder on the server"
        optional
        wide
        note="Terminals open here; blank means the home folder. For another folder on this server, add another SSH project."
      >
        <div className="flex gap-1.5">
          <input
            id="ssh-dir"
            autoFocus={first === "dir"}
            placeholder="/var/www/app"
            aria-invalid={wrong("dir")}
            aria-describedby="ssh-dir-note"
            className={inputClass(wrong("dir"))}
            {...register("dir")}
            {...input}
          />
          <BrowseServerButton host={host} ready={!!host && !!watch("user").trim()} disabled={busy} onClick={onBrowse} />
        </div>
      </FormField>

      <FormField id="ssh-name" label="Project name" wide error={nameError} note={nameHint}>
        <input
          id="ssh-name"
          placeholder="my-app"
          aria-invalid={!!errors.name}
          aria-describedby="ssh-name-note"
          className={inputClass(!!errors.name)}
          {...nameField}
          {...input}
          onBlur={(e) => {
            onNameLeft(e.target.value);
            void nameField.onBlur(e);
          }}
        />
      </FormField>
    </>
  );
}
