import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type ToastId = string | number;

export type ToastKind = "default" | "success" | "info" | "warning" | "error" | "loading";

export interface ToastAction {
  label: string;
  onClick: () => void;
  /** Leaves the toast up: its news still stands after this. */
  staysOpen?: boolean;
}

/** Work done in steps: how many are behind it, out of how many. */
export interface ToastProgress {
  step: number;
  steps: number;
}

/** More to read, folded under a button beside the title. Open, it says Hide and
 *  the toast stays until it's folded again or closed. */
export interface ToastFold {
  label: string;
  content: ReactNode;
}

/** What a notification is about, for the per-event channels in Settings. */
export type NotificationEvent =
  | "agentWaiting"
  | "agentDone"
  | "agentError"
  | "automation"
  | "autoPull"
  | "peers"
  | "sendLater"
  | "keepAwake"
  | "ci"
  | "serviceCrash"
  | "diskCleanup"
  | "diskLow"
  | "todoDay";

export interface ToastOptions {
  id?: ToastId;
  description?: ReactNode;
  /** Raw output, folded away under Details. */
  details?: string;
  /** What Copy error copies, when that isn't the words the toast shows; null
   *  for an error with nothing worth copying. */
  copy?: string | null;
  duration?: number;
  action?: ToastAction;
  cancel?: ToastAction;
  /** Puts a lone action on a row of its own, for a title that needs the width. */
  actionBelow?: boolean;
  /** More buttons after `action`, for toasts that offer several ways on. */
  actions?: ToastAction[];
  retry?: () => void;
  /** Words worth reading as written: an agent's question, a run's summary. */
  quote?: string;
  /** A short label beside the title, like the project a run belongs to. */
  tag?: string;
  /** In place of the kind's own icon, where the news has one people know it by. */
  icon?: LucideIcon;
  progress?: ToastProgress;
  /** Rows of its own under the text, for toasts that list several things. */
  content?: ReactNode;
  fold?: ToastFold;
  /** Leaves off the draining bar, on news where it would read as work under way. */
  hideCountdown?: boolean;
  event?: NotificationEvent;
  /** The project it's about, which can quiet it (projectNotify.ts). */
  project?: ToastProject;
  /** Asks something of you, which a project set to "only when it needs me"
   *  still shows. An agent waiting on you always does. */
  needsYou?: boolean;
  /** Once the toast is gone: closed, timed out or dismissed, or not shown at
   *  all because its news is turned off in the app. */
  onClose?: () => void;
}

export interface ToastProject {
  name: string;
  // The project it was duplicated from, whose setting it may follow.
  original?: string | null;
}

export interface ToastModel {
  id: ToastId;
  kind: ToastKind;
  title: ReactNode;
  description?: ReactNode;
  /** Raw output (git's stderr, a stack) folded under Details. */
  /** The description as it came, for Copy error. */
  reason?: string;
  details?: string;
  detailsOpen?: boolean;
  copy?: string | null;
  quote?: string;
  tag?: string;
  icon?: LucideIcon;
  progress?: ToastProgress;
  content?: ReactNode;
  fold?: ToastFold;
  hideCountdown?: boolean;
  actions: ToastAction[];
  actionBelow?: boolean;
  cancel?: ToastAction;
  retry?: () => void;
  event?: NotificationEvent;
  onClose?: () => void;
  count: number;
  duration: number;
  shownAt: number;
}
