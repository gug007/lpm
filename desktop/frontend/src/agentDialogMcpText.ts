// The words written from here into a form's text fields. Claude Code shows a long
// one in part, or over rows that don't tell a break from a space: the end of it
// while its field is highlighted, the start and "…" after. So its field here keeps
// all of it, to read and to change. One written in the terminal is known by its
// start alone, which stays here (`cut`) while its field shows the end of it.

import { packed } from "./agentDialogInput";
import { plainText, type McpForm, type McpFormField } from "./agentDialogMcpForm";

interface Written {
  form: string;
  texts: Map<string, string>;
  starts: Map<string, string>;
}

const written = new Map<string, Written>();

const formKey = (form: McpForm) => `${form.server}\0${form.message}`;

/** Keeps `text`, written into the highlighted field of the form `terminalId` shows. */
export function keepMcpText(terminalId: string, form: McpForm, text: string) {
  const field = form.fields.find((f) => f.current);
  if (!field) return;
  const kept = keptFor(terminalId, form);
  kept.texts.set(field.label, plainText(text));
  kept.starts.delete(field.label);
}

function keptFor(terminalId: string, form: McpForm): Written {
  const key = formKey(form);
  let kept = written.get(terminalId);
  if (kept?.form !== key) written.set(terminalId, (kept = { form: key, texts: new Map(), starts: new Map() }));
  return kept;
}

function shows(field: McpFormField, text: string): boolean {
  if (!field.value) return false;
  const shown = packed(field.value);
  const whole = packed(text);
  if (shown.endsWith("…")) return whole.startsWith(shown.slice(0, -1));
  return field.current ? whole.endsWith(shown) : whole === shown;
}

/** `form` with the whole of each text written into it that its rows show a part of. */
export function withMcpText(terminalId: string, form: McpForm): McpForm {
  if (written.get(terminalId)?.form !== formKey(form) && !form.fields.some((field) => field.cut)) return form;
  const { texts, starts } = keptFor(terminalId, form);
  const fields = form.fields.map((field): McpFormField => {
    const text = texts.get(field.label);
    if (text && shows(field, text)) return { ...field, value: text, cut: undefined };
    if (field.cut) {
      starts.set(field.label, field.value);
      texts.delete(field.label);
    }
    if (!field.cut && (!field.current || !field.value)) starts.delete(field.label);
    const start = starts.get(field.label);
    return start ? { ...field, value: start, cut: true } : field;
  });
  return { ...form, fields };
}
