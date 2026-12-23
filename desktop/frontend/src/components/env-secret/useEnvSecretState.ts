import { useCallback, useEffect, useRef, useState } from "react";
import { EnvSecretStates } from "../../../bridge/commands";
import { envSecret, type SecretState } from "../../envSecret";

export interface EnvSecretLook {
  state: SecretState | null;
  checking: boolean;
  // Asks 1Password, which may show its sign-in, so only ever on a click.
  check: (value?: string) => void;
}

export function useEnvSecretState(projectName: string, value: string): EnvSecretLook {
  const [state, setState] = useState<SecretState | null>(null);
  const [checking, setChecking] = useState(false);
  const turn = useRef(0);

  const look = useCallback(
    (asked: string, ask: boolean) => {
      const mine = ++turn.current;
      if (!envSecret(asked)) {
        setState(null);
        setChecking(false);
        return;
      }
      setChecking(ask);
      EnvSecretStates(projectName, [asked], ask)
        .then((states) => states[asked] ?? null)
        .catch((err): SecretState => ({ state: "failed", message: String(err) }))
        .then((found) => {
          if (mine !== turn.current) return;
          setState(found);
          setChecking(false);
        });
    },
    [projectName],
  );

  const asking = useRef<string | null>(null);
  useEffect(() => {
    if (asking.current === value) {
      asking.current = null;
      return;
    }
    look(value, false);
  }, [look, value]);
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  const check = useCallback(
    (next?: string) => {
      const asked = next ?? value;
      if (asked !== value) asking.current = asked;
      look(asked, true);
    },
    [look, value],
  );

  return { state, checking, check };
}
