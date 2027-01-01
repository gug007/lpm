import { useState, type Ref } from "react";
import type { ActionInfo } from "../../types";
import { ShowSecretButton } from "../ui/ShowSecretButton";

type ActionInput = NonNullable<ActionInfo["inputs"]>[number];

const FIELD =
  "w-full rounded-md border border-[var(--border)] bg-transparent py-1.5 pl-2.5 font-mono text-[13px] text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--text-secondary)]";

/** A question of an action's form that's answered by typing. A password stays
 *  hidden until asked to show. */
export function ActionInputField({
  input,
  value,
  onChange,
  ref,
}: {
  input: ActionInput;
  value: string;
  onChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const [shown, setShown] = useState(false);
  const secret = input.type === "password";
  const field = (
    <input
      ref={ref}
      type={secret && !shown ? "password" : "text"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={input.placeholder}
      className={`${FIELD} ${secret ? "pr-8" : "pr-2.5"}`}
      {...(secret && {
        "aria-label": input.label,
        autoComplete: "off",
        autoCapitalize: "off",
        autoCorrect: "off",
        spellCheck: false,
      })}
    />
  );
  if (!secret) return field;
  return (
    <span className="relative block">
      {field}
      <ShowSecretButton name={input.label} shown={shown} onToggle={() => setShown(!shown)} />
    </span>
  );
}
