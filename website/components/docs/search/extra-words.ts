import { PORT_IN_USE_PATH } from "@/lib/links";

// Words people search for that the page itself puts another way.
export const EXTRA_WORDS: Record<string, string> = {
  "/docs/install#remove": "uninstall delete",
  "/docs/install#troubleshooting": "error damaged blocked unidentified developer SmartScreen",
  "/docs/agents#alerts": "notifications notify alert sound",
  "/docs/chat-view": "conversation chat mode",
  "/docs/chat-view#cost": "tokens price",
  "/docs/todos-and-board": "to-do todo task list kanban",
  "/docs/todos-and-board#lanes": "kanban",
  "/docs/talk": "voice speak dictation microphone",
  "/docs/services": "port dev server localhost environment variables",
  "/docs/copies-and-worktrees#make": "clone duplicate",
  "/docs/copies-and-worktrees#good-to-know": "port conflict",
  "/docs/review-and-git#review": "diff",
  "/docs/review-and-git#commit": "PR push",
  "/docs/browser-tab": "web preview localhost",
  "/docs/browser-tab#widths": "responsive mobile",
  "/docs/browser-tab#sign-ins": "login password signin 2FA",
  "/docs/automations": "cron schedule",
  "/docs/automations#create": "cron",
  "/docs/accounts-and-usage": "quota rate limit tokens",
  "/docs/other-computers": "remote SSH host",
  "/docs/phone": "iOS mobile Android iPhone",
  "/docs/shortcuts": "hotkeys keybindings",
  [PORT_IN_USE_PATH]: "kill process free stop",
};
