import { TAB_CARD_KEY as KEY } from "./TabCardRow";

/** The tab card's "Account" row: a login, with its email when the name doesn't
 *  already say it. */
export function TabAccountRow({ label, email }: { label: string; email?: string }) {
  return (
    <>
      <span className={KEY}>Account</span>
      <span className="flex min-w-0 items-center gap-1.5 font-medium">
        <span className="shrink-0">{label}</span>
        {email && email !== label && <span className={`truncate font-normal ${KEY}`}>· {email}</span>}
      </span>
    </>
  );
}
