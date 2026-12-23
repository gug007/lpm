import { KeyRound, Pencil, Type, Vault } from "lucide-react";
import { keychainLabel, type SecretStore } from "../../envSecret";
import type { Platform } from "../../platform";
import { ContextMenuItem } from "../ui/ContextMenuItem";

interface EnvSecretMenuProps {
  projectName: string;
  current: SecretStore | null;
  keychain: Platform;
  onPlain: () => void;
  onKeychain: () => void;
  onOnePassword: () => void;
}

/** Where a variable's value lives. */
export function EnvSecretMenu({
  projectName,
  current,
  keychain,
  onPlain,
  onKeychain,
  onOnePassword,
}: EnvSecretMenuProps) {
  return (
    <div role="menu" className="py-1">
      <ContextMenuItem
        icon={<Type size={13} />}
        label="Plain text"
        description="Written in the config"
        checked={current === null}
        selected={current === null}
        onClick={onPlain}
      />
      <ContextMenuItem
        icon={<KeyRound size={13} />}
        label={keychainLabel(keychain, projectName)}
        description="The config only names it"
        checked={current === "keychain"}
        selected={current === "keychain"}
        trailing={current === "keychain" ? <Pencil size={11} /> : undefined}
        title={current === "keychain" ? "Change the value" : undefined}
        onClick={onKeychain}
      />
      <ContextMenuItem
        icon={<Vault size={13} />}
        label="1Password"
        description="Read when it starts"
        checked={current === "onePassword"}
        selected={current === "onePassword"}
        onClick={onOnePassword}
      />
    </div>
  );
}
