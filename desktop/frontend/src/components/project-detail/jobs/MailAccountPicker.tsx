import { RowMenu } from "./RowMenu";
import { RowMenuItem } from "./RowMenuItem";
import { mailAccountNamed } from "../../../jobsMail";
import type { MailAccount } from "../../settings/mailCommands";

// Which mail account starts the automation: any, or one of those connected. A
// saved name none of them has stays, marked, until another is picked.
export function MailAccountPicker({
  value,
  accounts,
  onChange,
  onConnect,
}: {
  value: string;
  // Undefined while they're being asked for.
  accounts: MailAccount[] | undefined;
  onChange: (name: string) => void;
  onConnect: () => void;
}) {
  const name = value.trim();
  const picked = mailAccountNamed(accounts ?? [], name);
  const lost = !!name && !!accounts && !picked;
  const label = picked?.name ?? (name || "Any account");

  return (
    <RowMenu
      ariaLabel={`Account: ${label}${lost ? ", not connected" : ""}`}
      label={lost ? `${label} · not connected` : label}
      menuClassName="w-max min-w-[240px] max-w-[min(360px,calc(100vw-32px))] overflow-y-auto p-1"
    >
      {(close) => {
        const pick = (next: string) => () => {
          onChange(next);
          close();
        };
        return (
          <>
            <RowMenuItem label="Any account" active={!name} onClick={pick("")} />
            {accounts?.map((a) => (
              <RowMenuItem
                key={a.id}
                label={a.name}
                detail={a.name === a.address ? undefined : a.address}
                active={a === picked}
                onClick={pick(a.name)}
              />
            ))}
            {lost && <RowMenuItem label={name} detail="Not connected" active onClick={close} />}
            {accounts && (
              <div className="mt-1 border-t border-[var(--border)] pt-1">
                <RowMenuItem
                  label={accounts.length > 0 ? "Connect another account" : "Connect an account"}
                  active={false}
                  onClick={() => {
                    close();
                    onConnect();
                  }}
                />
              </div>
            )}
          </>
        );
      }}
    </RowMenu>
  );
}
