import type { LucideIcon } from "lucide-react";
import { useYamlEditor } from "../hooks/useYamlEditor";
import { InstructionsCard } from "./InstructionsCard";
import { InstructionsFields } from "./InstructionsFields";
import { PageHeader } from "./ui/PageHeader";

interface InstructionsEditorProps {
  title: string;
  icon?: LucideIcon;
  description: string;
  defaultText: string;
  resetClears?: boolean;
  load: () => Promise<string>;
  save: (content: string) => Promise<void>;
  draftKey: string;
  onBack: () => void;
  backTitle?: string;
}

export function InstructionsEditor({
  title,
  icon,
  description,
  defaultText,
  resetClears,
  load,
  save,
  draftKey,
  onBack,
  backTitle = "Settings",
}: InstructionsEditorProps) {
  const { content, setContent, dirty, saving, error, discard, handleSave, handleSaveKey } =
    useYamlEditor(load, save, undefined, draftKey);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        icon={icon}
        title={title}
        description={description}
        back={{ label: backTitle, onClick: onBack }}
      />
      <InstructionsFields
        dirty={dirty}
        saving={saving}
        error={error}
        onDiscard={discard}
        onSave={handleSave}
      >
        <InstructionsCard
          label="Instructions"
          content={content}
          defaultText={defaultText}
          resetClears={resetClears}
          minRows={4}
          onChange={setContent}
          onKeyDown={handleSaveKey}
        />
      </InstructionsFields>
    </div>
  );
}
