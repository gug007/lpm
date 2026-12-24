import { KeyRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EnvSecretStates, EnvSecretStores } from "../../../bridge/commands";
import { envSecret, keychainReference, type SecretStores } from "../../envSecret";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { platform } from "../../platform";
import { EnvSecretChip } from "./EnvSecretChip";
import { EnvSecretMenu } from "./EnvSecretMenu";
import { KeychainValueForm } from "./KeychainValueForm";
import { OnePasswordPicker } from "./OnePasswordPicker";
import { OnePasswordSetup } from "./OnePasswordSetup";
import { useEnvSecretState } from "./useEnvSecretState";

interface EnvValueFieldProps {
  projectName: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  inputClassName: string;
}

type Step = "menu" | "keychain" | "onePassword";

const PANEL_WIDTH = 300;
const ASSUMED: SecretStores = { keychain: platform, onePassword: true };

/** A variable's value: typed here, or a reference to where the secret is kept. */
export function EnvValueField({ projectName, name, value, onChange, inputClassName }: EnvValueFieldProps) {
  const [step, setStep] = useState<Step | null>(null);
  const [stores, setStores] = useState<SecretStores | null>(null);
  const [replaces, setReplaces] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // A reference typed by hand stays text until the field is left; a pasted one is whole.
  const [typing, setTyping] = useState(false);
  const secret = envSecret(value);
  const { state, checking, check } = useEnvSecretState(projectName, typing ? "" : value);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open: step !== null,
    onClose: () => setStep(null),
    width: PANEL_WIDTH,
    flip: true,
  });
  const { keychain, onePassword } = stores ?? ASSUMED;

  const askStores = () => {
    EnvSecretStores(projectName).then(setStores, () => {});
  };
  const pointed = secret !== null && !typing;
  useEffect(() => {
    if (pointed) askStores();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointed, projectName]);

  useDismissOnEscape(step !== null, () => {
    setStep(null);
    triggerRef.current?.focus();
  });

  const open = () => {
    if (step) {
      setStep(null);
      return;
    }
    askStores();
    setStep("menu");
  };

  const keep = (reference: string) => {
    setStep(null);
    setTyping(false);
    onChange(reference);
    check(reference);
  };

  const toPlain = () => {
    setStep(null);
    if (secret) onChange("");
    requestAnimationFrame(() => input.current?.focus());
  };

  const inKeychain = secret?.store === "keychain";
  const keychainRef = inKeychain ? value.trim() : keychainReference(projectName, name);

  // A secret this variable already has in the keychain is used as it is, unless
  // there's a value here to put in its place.
  const toKeychain = async () => {
    const states = name.trim() ? await EnvSecretStates(projectName, [keychainRef], false).catch(() => null) : null;
    const there = states?.[keychainRef]?.state === "found";
    if (there && !inKeychain && (secret || !value.trim())) {
      keep(keychainRef);
      return;
    }
    setReplaces(there);
    setStep("keychain");
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      {secret && !typing ? (
        <EnvSecretChip
          secret={secret}
          state={state}
          checking={checking}
          keychain={keychain}
          open={step !== null}
          onOpen={open}
          onCheck={() => check()}
          className={`${inputClassName} w-full`}
          buttonRef={triggerRef}
        />
      ) : (
        <div className="relative flex">
          <input
            ref={input}
            type="text"
            value={value}
            onChange={(e) => {
              setTyping((e.nativeEvent as InputEvent).inputType !== "insertFromPaste");
              onChange(e.target.value);
            }}
            onBlur={() => setTyping(false)}
            placeholder="value"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            className={`${inputClassName} w-full pr-8!`}
          />
          <button
            ref={triggerRef}
            type="button"
            // Leaving the field can turn it into the chip, which would swallow this click.
            onMouseDown={(e) => e.preventDefault()}
            onClick={open}
            aria-haspopup="menu"
            aria-expanded={step !== null}
            aria-label="Where the value is kept"
            title="Keep it out of the config"
            className="absolute inset-y-0 right-1 my-auto flex h-5 w-6 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <KeyRound size={12} />
          </button>
        </div>
      )}
      {secret && state?.message && !checking && (
        <span role="status" className="text-[11px] leading-snug text-[var(--accent-amber-text)]">
          {state.message}
        </span>
      )}
      {step &&
        style &&
        createPortal(
          // Above every dialog the field can sit in (the highest is z-[120]).
          <div
            ref={panelRef}
            style={style}
            data-context-menu=""
            className="z-[130] flex flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
          >
            {step === "menu" && (
              <EnvSecretMenu
                projectName={projectName}
                current={secret?.store ?? null}
                keychain={keychain}
                onPlain={toPlain}
                onKeychain={toKeychain}
                onOnePassword={() => setStep("onePassword")}
              />
            )}
            {step === "keychain" && (
              <KeychainValueForm
                projectName={projectName}
                keychain={keychain}
                reference={keychainRef}
                nameless={!inKeychain && !name.trim()}
                initial={secret ? "" : value}
                replaces={replaces}
                onSaved={keep}
                onCancel={() => setStep(null)}
              />
            )}
            {step === "onePassword" &&
              (onePassword ? (
                <OnePasswordPicker projectName={projectName} onPick={keep} />
              ) : (
                <OnePasswordSetup onAgain={askStores} />
              ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
