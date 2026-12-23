import { Check, ChevronDown, KeyRound, Vault } from "lucide-react";
import type { Ref } from "react";
import { keychainName, type EnvSecret, type SecretState } from "../../envSecret";
import type { Platform } from "../../platform";

interface EnvSecretChipProps {
  secret: EnvSecret;
  state: SecretState | null;
  checking: boolean;
  keychain: Platform;
  open: boolean;
  onOpen: () => void;
  onCheck: () => void;
  className: string;
  buttonRef: Ref<HTMLButtonElement>;
}

const WORDS: Partial<Record<SecretState["state"], string>> = {
  missing: "Not found",
  locked: "Locked",
  noTool: "Not set up",
  failed: "Can’t read",
};

export function EnvSecretChip({
  secret,
  state,
  checking,
  keychain,
  open,
  onOpen,
  onCheck,
  className,
  buttonRef,
}: EnvSecretChipProps) {
  const Icon = secret.store === "onePassword" ? Vault : KeyRound;
  const store = secret.store === "keychain" ? keychainName(keychain) : "1Password";
  const word = state && WORDS[state.state];
  return (
    <div className={`${className} flex items-center gap-1.5 font-sans!`}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${store}, ${secret.place}`}
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left outline-none"
      >
        <Icon size={13} className="shrink-0 text-[var(--text-muted)]" />
        <span className="shrink-0 text-[var(--text-secondary)]">{store}</span>
        <span className="min-w-0 truncate text-[var(--text-primary)]" title={secret.place}>
          {secret.place}
        </span>
        <ChevronDown size={12} className="shrink-0 text-[var(--text-muted)]" />
      </button>
      {checking ? (
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Checking…</span>
      ) : state?.state === "found" ? (
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-[var(--accent-green)]">
          <Check size={12} />
          Found
        </span>
      ) : state?.state === "unknown" ? (
        <button
          type="button"
          onClick={onCheck}
          className="shrink-0 rounded px-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          Check
        </button>
      ) : word ? (
        <button
          type="button"
          onClick={secret.store === "keychain" ? onOpen : onCheck}
          title={secret.store === "keychain" ? undefined : "Check again"}
          className="shrink-0 rounded px-1 text-[11px] font-medium text-[var(--accent-amber-text)] hover:underline"
        >
          {word}
        </button>
      ) : null}
    </div>
  );
}
