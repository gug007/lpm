import { useCallback, useState, type ClipboardEvent } from "react";
import type { UseFormReturn } from "react-hook-form";
import { hostLineProblem, readHostLine } from "../../forms/sshHostLine";
import type { SshProjectForm } from "../../forms/sshProject";

// Takes a whole ssh command left in the Host field apart into the form's
// fields. Only what the line names replaces what is typed in the others.
export function useSshHostLine({ setValue, getValues }: UseFormReturn<SshProjectForm>) {
  const [from, setFrom] = useState<{ line: string; host: string } | null>(null);

  const take = useCallback(
    (text: string): boolean => {
      const target = readHostLine(text);
      if (!target) return false;
      setValue("host", target.host, { shouldValidate: true });
      if (target.user) setValue("user", target.user, { shouldValidate: true });
      if (target.port) setValue("port", String(target.port), { shouldValidate: true });
      if (target.key) setValue("key", target.key);
      setFrom({ line: text.trim().replace(/\s+/g, " "), host: target.host });
      return true;
    },
    [setValue],
  );

  const onPaste = useCallback(
    (e: ClipboardEvent<HTMLInputElement>) => {
      const field = e.currentTarget;
      const whole = field.selectionStart === 0 && field.selectionEnd === field.value.length;
      const text = e.clipboardData.getData("text").trim();
      if (!whole || /[\r\n]/.test(text)) return;
      if (take(text)) return e.preventDefault();
      if (!hostLineProblem(text)) return;
      e.preventDefault();
      setValue("host", text, { shouldValidate: true });
    },
    [setValue, take],
  );

  return {
    onPaste,
    /** For leaving the field, and for sending the form from inside it. */
    settle: useCallback(() => take(getValues("host")), [take, getValues]),
    /** The line the fields came from, until the host is another one. */
    lineFor: (host: string) => (from && from.host === host ? from.line : null),
  };
}
