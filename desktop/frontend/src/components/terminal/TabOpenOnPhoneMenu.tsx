import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { RemoteOpenOnPhone, RemoteTabPhones } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";

interface Phone {
  id: string;
  name: string;
}

interface TabOpenOnPhoneMenuProps {
  projectName: string;
  terminalId: string;
  onClose: () => void;
}

/** "Open on <phone>", or "Open on ▸" when several are paired: the tab opens at
 *  once on a phone showing lpm Link, else from a notification. Absent where no
 *  phone is paired with the tab's computer, and in the Terminals view, which no
 *  phone lists. */
export function TabOpenOnPhoneMenu({ projectName, terminalId, onClose }: TabOpenOnPhoneMenuProps) {
  const [phones, setPhones] = useState<Phone[]>([]);
  useEffect(() => {
    if (projectName === GLOBAL_TERMINALS_KEY) return;
    let live = true;
    RemoteTabPhones(projectName)
      .then((list: unknown) => {
        if (live && Array.isArray(list)) setPhones(list as Phone[]);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [projectName]);
  if (phones.length === 0) return null;

  const open = (phone: Phone) => {
    onClose();
    RemoteOpenOnPhone(projectName, terminalId, phone.id)
      .then(() => toast.success(`Sent to ${phone.name}`))
      .catch((err: unknown) => toast.error(String(err)));
  };
  const icon = <Smartphone size={12} />;
  if (phones.length === 1) {
    return <ContextMenuItem label={`Open on ${phones[0].name}`} icon={icon} onClick={() => open(phones[0])} />;
  }
  return (
    <ContextMenuSubmenu label="Open on" icon={icon}>
      <div className="min-w-48">
        {phones.map((phone) => (
          <ContextMenuItem key={phone.id} label={phone.name} onClick={() => open(phone)} />
        ))}
      </div>
    </ContextMenuSubmenu>
  );
}
