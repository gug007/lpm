import { useMemo } from "react";
import { create } from "zustand";
import { LoadComposerActions, SaveComposerActions } from "../../bridge/commands";
import defaults from "./composerActions.defaults.json";
import {
  BookOpen,
  Briefcase,
  Code2,
  Feather,
  FileText,
  Languages,
  ListChecks,
  Maximize2,
  MessageSquare,
  Minimize2,
  ScrollText,
  Smile,
  Sparkles,
  SpellCheck,
  Wand2,
  Zap,
  type LucideIcon,
} from "lucide-react";

// A user-defined composer action: an AI instruction that transforms the current
// composer text (improve a prompt, rewrite it, fix grammar, etc.). Stored in its
// own file (~/.lpm/composer-actions.json) so the set is shared across every
// terminal and survives restart.
export interface ComposerAction {
  id: string;
  icon: string; // a key into COMPOSER_ACTION_ICONS; falls back to a sparkle
  label: string; // shown as the tooltip / list label
  instruction: string; // the AI prompt applied to the text
  enabled: boolean; // only enabled actions appear in the composer
}

// The icon palette offered when creating/editing an action. Kept small and
// purposeful so the picker stays a single tidy row rather than an icon dump.
export const COMPOSER_ACTION_ICONS: { name: string; Icon: LucideIcon }[] = [
  { name: "sparkles", Icon: Sparkles },
  { name: "wand", Icon: Wand2 },
  { name: "zap", Icon: Zap },
  { name: "spellcheck", Icon: SpellCheck },
  { name: "minimize", Icon: Minimize2 },
  { name: "maximize", Icon: Maximize2 },
  { name: "list", Icon: ListChecks },
  { name: "languages", Icon: Languages },
  { name: "briefcase", Icon: Briefcase },
  { name: "code", Icon: Code2 },
  { name: "file", Icon: FileText },
  { name: "scroll", Icon: ScrollText },
  { name: "book", Icon: BookOpen },
  { name: "message", Icon: MessageSquare },
  { name: "feather", Icon: Feather },
  { name: "smile", Icon: Smile },
];

const ICON_MAP = new Map(COMPOSER_ACTION_ICONS.map((i) => [i.name, i.Icon]));

export const DEFAULT_ACTION_ICON = "sparkles";

export function composerActionIcon(name: string): LucideIcon {
  return ICON_MAP.get(name) ?? Sparkles;
}

// Seeded actions. The two everyday rewrites are enabled out of the box; the
// rest stay disabled so the composer stays clean until the user opts in.
export const DEFAULT_COMPOSER_ACTIONS: ComposerAction[] = defaults;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function seedDefaults(): ComposerAction[] {
  return DEFAULT_COMPOSER_ACTIONS.map((a) => ({ ...a }));
}

// Pull the action array out of the loaded file. The backend returns the file's
// JSON (we save `{ actions: [...] }`) or Null when the file is absent; a bare
// array is also accepted defensively. Returns null when there's nothing valid.
function extractList(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const arr = (raw as { actions?: unknown }).actions;
    if (Array.isArray(arr)) return arr;
  }
  return null;
}

// Validate the loaded file into a clean list. An absent/corrupt file (first run)
// yields the seeded defaults; a saved-but-empty list stays empty.
function normalizeComposerActions(raw: unknown): ComposerAction[] {
  const list = extractList(raw);
  if (list === null) return seedDefaults();
  return list.filter(isRecord).map((a) => ({
    id: typeof a.id === "string" && a.id ? a.id : crypto.randomUUID(),
    icon: typeof a.icon === "string" && a.icon ? a.icon : DEFAULT_ACTION_ICON,
    label: typeof a.label === "string" ? a.label : "",
    instruction: typeof a.instruction === "string" ? a.instruction : "",
    enabled: a.enabled === true,
  }));
}

export function createComposerAction(): ComposerAction {
  return { id: crypto.randomUUID(), icon: DEFAULT_ACTION_ICON, label: "", instruction: "", enabled: true };
}

interface ComposerActionsStore {
  actions: ComposerAction[];
  hydrate: () => Promise<void>;
  save: (actions: ComposerAction[]) => Promise<void>;
}

// Reactive, file-backed store. Seeded with the defaults so the UI has something
// before hydrate resolves; main.tsx awaits hydrate() before first render.
export const useComposerActionsStore = create<ComposerActionsStore>((set) => ({
  actions: seedDefaults(),
  hydrate: async () => {
    try {
      const raw = await LoadComposerActions();
      set({ actions: normalizeComposerActions(raw) });
    } catch {
      set({ actions: seedDefaults() });
    }
  },
  // Optimistically update in memory, then write the file. The list is wrapped in
  // `{ actions }` so the file shape stays self-describing.
  save: async (actions) => {
    set({ actions });
    try {
      await SaveComposerActions({ actions });
    } catch {
      // Best-effort persistence; the in-memory state already reflects the change.
    }
  },
}));

export function hydrateComposerActions(): Promise<void> {
  return useComposerActionsStore.getState().hydrate();
}

export function saveComposerActions(list: ComposerAction[]): Promise<void> {
  return useComposerActionsStore.getState().save(list);
}

// Reactive view of the full action list.
export function useComposerActions(): ComposerAction[] {
  return useComposerActionsStore((s) => s.actions);
}

// Just the enabled actions, in order — what the composer surfaces.
export function useEnabledComposerActions(): ComposerAction[] {
  const actions = useComposerActionsStore((s) => s.actions);
  return useMemo(() => actions.filter((a) => a.enabled), [actions]);
}
