import { useId } from "react";
import { keepServicesText, stopServicesText, type ServicesPlace } from "../quitServices";
import { KeepAwakeCheckbox } from "./KeepAwakeCheckbox";

interface QuitServicesBoxProps {
  services: ServicesPlace[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** The running services, which quitting leaves up unless this is ticked. */
export function QuitServicesBox({ services, checked, onChange }: QuitServicesBoxProps) {
  const id = useId();
  return (
    <label htmlFor={id} className="group mt-3.5 flex cursor-pointer gap-2.5 border-t border-[var(--border)] pt-3.5">
      <span className="flex h-5 shrink-0 items-center">
        <KeepAwakeCheckbox id={id} checked={checked} onChange={onChange} />
      </span>
      <span className="min-w-0 break-words">
        <span className="block leading-5 text-[var(--text-primary)]">{stopServicesText(services)}</span>
        <span className="block text-xs text-[var(--text-muted)]">{keepServicesText(services, checked)}</span>
      </span>
    </label>
  );
}
