import { useEffect, useState } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import type { SshProjectForm } from "../../forms/sshProject";
import { modalErrorInputClass, modalInputClass, modalInputDefaults } from "../../forms/styles";
import { BrowseServerButton } from "./BrowseServerButton";
import { FormField } from "./FormField";

const inputClass = (invalid: boolean) => `${modalInputClass} ${invalid ? modalErrorInputClass : ""}`;

// Everything typed about an SSH project: the server, the folder on it and the
// project's name.
export function SshProjectFields({
  form,
  busy,
  focus,
  nameHint,
  onNameTyped,
  onNameLeft,
  onBrowse,
}: {
  form: UseFormReturn<SshProjectForm>;
  busy: boolean;
  focus: "host" | "user" | "dir";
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
      <FormField id="ssh-host" label="Host" wide error={errors.host?.message}>
        <input
          id="ssh-host"
          autoFocus={first === "host"}
          placeholder="example.com or 10.0.0.5"
          aria-invalid={!!errors.host}
          className={inputClass(!!errors.host)}
          {...register("host")}
          {...input}
        />
      </FormField>

      <FormField id="ssh-user" label="User" error={errors.user?.message}>
        <input
          id="ssh-user"
          autoFocus={first === "user"}
          placeholder="root"
          aria-invalid={!!errors.user}
          className={inputClass(!!errors.user)}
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
              aria-invalid={!!errors.port}
              className={inputClass(!!errors.port)}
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
          aria-describedby="ssh-key-note"
          className={modalInputClass}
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
            aria-describedby="ssh-dir-note"
            className={modalInputClass}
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
