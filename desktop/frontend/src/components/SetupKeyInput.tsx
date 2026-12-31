import type { Ref } from "react";
import { FIELD_CLASS, FIELD_WRONG } from "./ui/fields";
import { FieldProblem } from "./sites/FieldProblem";

// The key a site shows beside its QR code, being pasted.
export function SetupKeyInput({
  value,
  onChange,
  placeholder,
  problem,
  className = "px-2.5 py-1.5",
  inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  problem: string;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <>
      <input
        ref={inputRef}
        aria-label="Authenticator setup key"
        className={`${FIELD_CLASS} font-mono text-[12px] ${className} ${problem ? FIELD_WRONG : ""}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={!!problem}
        aria-describedby={problem ? "login-key-problem" : undefined}
      />
      {problem && <FieldProblem id="login-key-problem">{problem}</FieldProblem>}
    </>
  );
}
