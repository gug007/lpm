import type { ReactNode } from "react";

// The name of a button or menu in lpm, as it reads on the screen.
export default function SetupLabel({ children }: { children: ReactNode }) {
  return <span className="font-medium text-gray-900 dark:text-gray-100">{children}</span>;
}
