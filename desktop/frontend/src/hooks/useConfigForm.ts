import { useMemo, useState } from "react";
import { parseYaml, serializeToYaml, type ConfigForm } from "../visualConfigYaml";

interface OpenForm {
  form: ConfigForm;
  // The text the form was read from, which holds what the form doesn't show.
  base: string;
  // The text it stands for now.
  yaml: string;
}

type ConfigFormState =
  | { form: ConfigForm; error: ""; update: (patch: Partial<ConfigForm>) => void }
  | { form: null; error: string };

function read(content: string): OpenForm | { form: null; error: string } {
  try {
    return { form: parseYaml(content), base: content, yaml: content };
  } catch (error) {
    return { form: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** The config form over the file's text. Its edits are kept as made rather than
 *  read back from the text, which can't hold a row without a name or with one
 *  already taken. Text that changed any other way is read again. */
export function useConfigForm(content: string, onChange: (yaml: string) => void): ConfigFormState {
  const [edited, setEdited] = useState<OpenForm | null>(null);
  const open = useMemo(() => (edited?.yaml === content ? edited : read(content)), [edited, content]);
  if (!open.form) return { form: null, error: open.error };

  const { form, base } = open;
  const update = (patch: Partial<ConfigForm>) => {
    const next = { ...form, ...patch };
    const yaml = serializeToYaml(next, base);
    const sameFile = yaml === serializeToYaml(form, base);
    setEdited({ form: next, base, yaml: sameFile ? content : yaml });
    if (!sameFile) onChange(yaml);
  };
  return { form, error: "", update };
}
