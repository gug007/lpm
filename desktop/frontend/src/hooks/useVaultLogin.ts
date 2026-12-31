import { useCallback, useEffect, useRef, useState } from "react";
import { LoginVaultItem } from "../../bridge/commands";
import type { SiteRow, VaultItem, VaultLogin, VaultLoginHas } from "../sites";

export interface VaultPick {
  /** The item's name; empty for a login with a password of its own. */
  title: string;
  /** To save: a new pick. The one a saved login already has stays as it is. */
  item?: VaultItem;
  /** lpm makes the site's codes from it. */
  makesCode: boolean;
  problem: string;
  /** It has nothing to sign in with. */
  empty: boolean;
  pick: (login: VaultLogin) => void;
  clear: () => void;
}

/** The 1Password item a login being added or changed is read from. `onHas` hears
 * what the picked one has, once 1Password has opened it. */
export function useVaultLogin(
  project: string,
  editing: SiteRow | null,
  onHas: (has: Pick<VaultLoginHas, "username" | "code">) => void,
): VaultPick {
  const [title, setTitle] = useState(editing?.item ?? "");
  const [item, setItem] = useState<VaultItem>();
  const [makesCode, setMakesCode] = useState(false);
  const [problem, setProblem] = useState("");
  const [empty, setEmpty] = useState(false);
  const turn = useRef(0);
  const hears = useRef(onHas);
  hears.current = onHas;
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  const pick = useCallback(
    ({ id, vaultId, title, username }: VaultLogin) => {
      const mine = ++turn.current;
      setItem({ id, vaultId, title });
      setTitle(title);
      setMakesCode(false);
      setProblem("");
      setEmpty(false);
      hears.current({ username, code: false });
      LoginVaultItem(project, id, vaultId).then(
        (has) => {
          if (mine !== turn.current) return;
          setMakesCode(has.code);
          setEmpty(!has.password);
          if (!has.password) setProblem(`“${title}” has no password in 1Password.`);
          hears.current(has);
        },
        (err) => mine === turn.current && setProblem(String(err)),
      );
    },
    [project],
  );

  const clear = useCallback(() => {
    turn.current += 1;
    setItem(undefined);
    setTitle("");
    setMakesCode(false);
    setProblem("");
    setEmpty(false);
  }, []);

  return { title, item, makesCode, problem, empty, pick, clear };
}
