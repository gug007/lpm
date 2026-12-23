import type { ComponentType } from "react";
import { AgentSection } from "@/components/config/ai/agent-section";
import { ActionsSection } from "@/components/config/sections/actions-section";
import { DetectionSection } from "@/components/config/sections/detection-section";
import { EditorSection } from "@/components/config/sections/editor-section";
import { GlobalSection } from "@/components/config/sections/global-section";
import { LayersSection } from "@/components/config/sections/layers-section";
import { PathSection } from "@/components/config/sections/path-section";
import { ProfilesSection } from "@/components/config/sections/profiles-section";
import { ProjectSection } from "@/components/config/sections/project-section";
import { RecipesSection } from "@/components/config/sections/recipes-section";
import { ServicesSection } from "@/components/config/sections/services-section";
import { TemplatesSection } from "@/components/config/sections/templates-section";
import { TerminalsSection } from "@/components/config/sections/terminals-section";
import { ValidationSection } from "@/components/config/sections/validation-section";
import { ZonesSection } from "@/components/config/sections/zones-section";
import type { DocsSlug } from "@/lib/docs-pages";
import { CliReference } from "./cli-reference";
import { ConceptsGuide } from "./concepts-guide";
import { AccountsGuide } from "./guides/accounts-guide";
import { AgentsGuide } from "./guides/agents-guide";
import { AutomationsGuide } from "./guides/automations-guide";
import { BrowserTabGuide } from "./guides/browser-tab-guide";
import { ChatViewGuide } from "./guides/chat-view-guide";
import { ComputersGuide } from "./guides/computers-guide";
import { ConductorGuide } from "./guides/conductor-guide";
import { CopiesGuide } from "./guides/copies-guide";
import { PhoneGuide } from "./guides/phone-guide";
import { QuickstartGuide } from "./guides/quickstart-guide";
import { ReviewGuide } from "./guides/review-guide";
import { TalkGuide } from "./guides/talk-guide";
import { TodosGuide } from "./guides/todos-guide";
import { InstallGuide } from "./install-guide";
import { ShortcutsReference } from "./shortcuts-reference";

export const DOCS_CONTENT: Record<DocsSlug, ComponentType> = {
  quickstart: QuickstartGuide,
  install: InstallGuide,
  concepts: ConceptsGuide,
  "ask-your-agent": AgentSection,
  editor: EditorSection,
  "move-from-conductor": ConductorGuide,
  agents: AgentsGuide,
  "chat-view": ChatViewGuide,
  "todos-and-board": TodosGuide,
  talk: TalkGuide,
  "copies-and-worktrees": CopiesGuide,
  "review-and-git": ReviewGuide,
  "browser-tab": BrowserTabGuide,
  automations: AutomationsGuide,
  "accounts-and-usage": AccountsGuide,
  "other-computers": ComputersGuide,
  phone: PhoneGuide,
  project: ProjectSection,
  detection: DetectionSection,
  services: ServicesSection,
  actions: ActionsSection,
  terminals: TerminalsSection,
  zones: ZonesSection,
  profiles: ProfilesSection,
  layers: LayersSection,
  "global-config": GlobalSection,
  templates: TemplatesSection,
  cli: CliReference,
  shortcuts: ShortcutsReference,
  recipes: RecipesSection,
  "path-resolution": PathSection,
  validation: ValidationSection,
};
