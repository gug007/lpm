import type { ReactNode } from "react";
import { LOCAL_MACHINE } from "../../settingsMachine";
import type { PeerClient } from "../../peer/usePeerState";
import type { View } from "../../store/app";
import { SettingsLayout } from "./SettingsLayout";
import { useLocalSettingsTarget } from "./useLocalSettingsTarget";

export function LocalSettings({
  peers,
  picker,
  subpage,
  onNavigate,
}: {
  peers: readonly PeerClient[];
  picker: ReactNode;
  subpage?: ReactNode;
  onNavigate: (view: View) => void;
}) {
  const target = useLocalSettingsTarget();
  return (
    <SettingsLayout
      machine={LOCAL_MACHINE}
      target={target}
      peers={peers}
      picker={picker}
      subpage={subpage}
      onNavigate={onNavigate}
    />
  );
}
