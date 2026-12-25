import { NotesReadAttachment, NotesReadFileAsInput } from "../../../bridge/commands";
import { main } from "../../../bridge/models";
import { base64ToBytes, bytesToBase64 } from "../../download";
import { toast } from "../../notifications/toast";
import type { DraftFile } from "../../store/noteDrafts";

const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;

async function fromFile(file: File): Promise<DraftFile | null> {
  if (file.size > MAX_ATTACHMENT_BYTES) {
    toast.error(`${file.name} exceeds 100MB limit`);
    return null;
  }
  return {
    id: crypto.randomUUID(),
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    data: new Uint8Array(await file.arrayBuffer()),
  };
}

async function fromPath(path: string): Promise<DraftFile | null> {
  try {
    const input = await NotesReadFileAsInput(path);
    const data = base64ToBytes(input.data);
    return {
      id: crypto.randomUUID(),
      name: input.name,
      mimeType: input.mimeType || "application/octet-stream",
      size: data.byteLength,
      data,
    };
  } catch (err) {
    toast.error(`Attach: ${err}`);
    return null;
  }
}

const readable = async (files: Promise<DraftFile | null>[]) =>
  (await Promise.all(files)).filter((f): f is DraftFile => f !== null);

export const readFiles = (files: FileList | File[]) => readable(Array.from(files).map(fromFile));

export const readPaths = (paths: string[]) => readable(paths.map(fromPath));

/** The file as a note takes it, read back from the draft when only that has it. */
export async function asAttachment(projectName: string, file: DraftFile): Promise<main.NotesAttachmentInput> {
  const { name, mimeType, data, hash } = file;
  return main.NotesAttachmentInput.createFrom({
    name,
    mimeType,
    data: data ? bytesToBase64(data) : await NotesReadAttachment(projectName, hash),
  });
}
