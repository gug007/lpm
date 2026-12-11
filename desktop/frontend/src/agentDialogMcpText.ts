// The words written from here into a form's text fields. Claude Code shows a long
// one in part: the end of it while its field is highlighted, the start and "…"
// after. So its field here keeps all of it, to read and to change.

import { plainText, type McpForm, type McpFormField } from "./agentDialogMcpForm";

interface Written {
  form: string;
  texts: Map<string, string>;
}

const written = new Map<string, Written>();

const formKey = (form: McpForm) => `${form.server}\0${form.message}`;

/** Keeps `text`, written into the highlighted field of the form `terminalId` shows. */
export function keepMcpText(terminalId: string, form: McpForm, text: string) {
  const field = form.fields.find((f) => f.current);
  if (!field) return;
  const key = formKey(form);
  let kept = written.get(terminalId);
  if (kept?.form !== key) written.set(terminalId, (kept = { form: key, texts: new Map() }));
  kept.texts.set(field.label, plainText(text));
}

function shows(field: McpFormField, text: string): boolean {
  if (!field.value) return false;
  if (field.value.endsWith("…")) return text.startsWith(field.value.slice(0, -1).trimEnd());
  return field.current && text.endsWith(field.value);
}

/** `form` with the whole of each text written into it that its rows show a part of. */
export function withMcpText(terminalId: string, form: McpForm): McpForm {
  const kept = written.get(terminalId);
  if (!kept || kept.form !== formKey(form)) return form;
  const fields = form.fields.map((field) => {
    const text = kept.texts.get(field.label);
    return text && text !== field.value && shows(field, text) ? { ...field, value: text } : field;
  });
  return { ...form, fields };
}
