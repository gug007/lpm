import type { ReactNode } from "react";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { TabCrashed } from "../ui/TabCrashed";

const TABS = {
  toolkit: "Agent setup tab",
  files: "Files tab",
  commands: "Skills tab",
  todos: "To-dos tab",
  notes: "Notes tab",
  pulls: "Pull requests tab",
  pull: "pull request tab",
  automations: "Automations tab",
};

/** Keeps a tab that breaks to itself, and says which one it was: `scope`, or a
 *  mini app by its name. */
export function TabErrorBoundary({
  id,
  focused,
  children,
  ...tab
}: {
  id: string;
  focused: boolean;
  children: ReactNode;
} & ({ scope: keyof typeof TABS } | { scope: "app"; name: string })) {
  const what = tab.scope === "app" ? /\bapp$/i.test(tab.name) ? tab.name : `${tab.name} app` : TABS[tab.scope];
  return (
    <ErrorBoundary
      resetKey={id}
      scope={tab.scope}
      fallback={(crash) => <TabCrashed what={what} focused={focused} {...crash} />}
    >
      {children}
    </ErrorBoundary>
  );
}
