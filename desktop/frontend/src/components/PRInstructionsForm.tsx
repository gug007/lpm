import type { KeyboardEvent } from "react";
import { useYamlEditor } from "../hooks/useYamlEditor";
import {
  DEFAULT_PR_TITLE_INSTRUCTIONS,
  DEFAULT_PR_DESCRIPTION_INSTRUCTIONS,
} from "../aiInstructions";
import { hasPrimaryMod } from "../keyEvents";
import { InstructionsCard } from "./InstructionsCard";
import { InstructionsFields } from "./InstructionsFields";

interface PRInstructionsFormProps {
  titleLoad: () => Promise<string>;
  titleSave: (content: string) => Promise<void>;
  descLoad: () => Promise<string>;
  descSave: (content: string) => Promise<void>;
  draftKey: string;
  // A project's reset clears its texts so the global ones apply again.
  resetClears?: boolean;
}

export function PRInstructionsForm({
  titleLoad,
  titleSave,
  descLoad,
  descSave,
  draftKey,
  resetClears,
}: PRInstructionsFormProps) {
  const title = useYamlEditor(titleLoad, titleSave, undefined, `${draftKey}:title`);
  const desc = useYamlEditor(descLoad, descSave, undefined, `${draftKey}:description`);

  const handleSave = async () => {
    await Promise.all([
      title.dirty ? title.handleSave() : undefined,
      desc.dirty ? desc.handleSave() : undefined,
    ]);
  };

  const discard = () => {
    title.discard();
    desc.discard();
  };

  const handleSaveKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key.toLowerCase() === "s" && hasPrimaryMod(e)) {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <InstructionsFields
      dirty={title.dirty || desc.dirty}
      saving={title.saving || desc.saving}
      error={title.error || desc.error}
      onDiscard={discard}
      onSave={handleSave}
    >
      <InstructionsCard
        label="Title"
        content={title.content}
        defaultText={DEFAULT_PR_TITLE_INSTRUCTIONS}
        resetClears={resetClears}
        minRows={2}
        onChange={title.setContent}
        onKeyDown={handleSaveKey}
      />
      <InstructionsCard
        label="Description"
        content={desc.content}
        defaultText={DEFAULT_PR_DESCRIPTION_INSTRUCTIONS}
        resetClears={resetClears}
        minRows={2}
        onChange={desc.setContent}
        onKeyDown={handleSaveKey}
      />
    </InstructionsFields>
  );
}
