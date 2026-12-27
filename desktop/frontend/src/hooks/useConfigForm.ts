import { useMemo, useState } from "react";
import {
  removeRow,
  restoreRow,
  settleRemovals,
  withoutRemoved,
  type ConfigSectionName,
  type FormWithRemovals,
  type RemovedRow,
} from "../configRemovals";
import { parseYaml, serializeToYaml, type ConfigForm } from "../visualConfigYaml";

interface OpenForm extends FormWithRemovals {
  // The text the form was read from, which holds what the form doesn't show.
  base: string;
  // The text it stands for now.
  yaml: string;
}

type ConfigFormState =
  | {
      form: ConfigForm;
      error: "";
      update: (patch: Partial<ConfigForm>) => void;
      // The rows taken out since the last save, each of which can come back.
      removed: RemovedRow[];
      remove: (section: ConfigSectionName, index: number) => void;
      restore: (removed: RemovedRow) => void;
    }
  | { form: null; error: string };

function read(content: string): OpenForm | { form: null; error: string } {
  try {
    return { form: parseYaml(content), removed: [], base: content, yaml: content };
  } catch (error) {
    return { form: null, error: error instanceof Error ? error.message : String(error) };
  }
}

const write = ({ form, removed }: FormWithRemovals, base: string) => serializeToYaml(withoutRemoved(form, removed), base);

/** The config form over the file's text. Its edits are kept as made rather than
 *  read back from the text, which can't hold a row without a name or with one
 *  already taken. Text that changed any other way is read again. */
export function useConfigForm(content: string, saved: string, onChange: (yaml: string) => void): ConfigFormState {
  const [edited, setEdited] = useState<OpenForm | null>(null);
  const open = useMemo(
    () => (edited?.yaml === content ? settleRemovals(edited, saved) : read(content)),
    [edited, content, saved],
  );
  if (!open.form) return { form: null, error: open.error };

  const { form, removed, base } = open;
  const change = (next: FormWithRemovals) => {
    const yaml = write(next, base);
    const sameFile = yaml === write(open, base);
    setEdited({ ...next, base, yaml: sameFile ? content : yaml });
    if (!sameFile) onChange(yaml);
  };
  return {
    form,
    error: "",
    update: (patch) => change({ form: { ...form, ...patch }, removed }),
    removed,
    remove: (section, index) => change(removeRow(open, section, index, saved)),
    restore: (taken) => change(restoreRow(open, taken)),
  };
}
