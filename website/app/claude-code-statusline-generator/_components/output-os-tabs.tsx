"use client";

import { OptionSwitch } from "./option-switch";
import { OS_LIST, type Os } from "./output-os";

export function OutputOsTabs({ value, onChange }: { value: Os; onChange: (os: Os) => void }) {
  return (
    <OptionSwitch
      label="Your system"
      value={value}
      options={OS_LIST}
      onChange={onChange}
      segmented
      itemClassName="text-[13px]!"
    />
  );
}
