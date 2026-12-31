import { useCallback, useRef, useState } from "react";
import { PickFiles } from "../../../bridge/commands";
import { errorText } from "../../errorText";
import { toast } from "../../notifications/toast";
import { basename } from "../../path";
import { isPeerRoot } from "../../peer/markers";
import { putBlocked, putFile, takenNames } from "../../peer/putFiles";
import type { ProjectInfo } from "../../types";
import { ancestorsOf } from "./treeModel";

/** Files waiting for an answer about the ones already there. */
export interface UploadQuestion {
  dir: string;
  paths: string[];
  taken: string[];
}

export interface FileUploads {
  /** What came in last, for the list to select. */
  arrived: readonly string[];
  question: UploadQuestion | null;
  pick: (dir: string) => void;
  send: (dir: string, paths: string[]) => void;
  answer: (choice: "replace" | "skip" | "cancel") => void;
}

/** Only for a project on another computer, whose files are on that computer
 *  itself rather than on an SSH server behind it. */
export function canUpload(project: Pick<ProjectInfo, "root" | "isRemote"> | undefined): boolean {
  return !!project && !project.isRemote && isPeerRoot(project.root);
}

interface FileUploadsOptions {
  root: string;
  load: (dir: string) => Promise<void>;
  // What puts a folder's row on screen, open, for what arrived to show in.
  expandDirs: (dirs: string[]) => void;
}

/** Files of this computer sent into the folders of a project on another one. */
export function useFileUploads({ root, load, expandDirs }: FileUploadsOptions): FileUploads {
  const [arrived, setArrived] = useState<readonly string[]>([]);
  const [question, setQuestion] = useState<UploadQuestion | null>(null);
  const picking = useRef(false);

  const put = useCallback(
    async (dir: string, paths: string[], replace: ReadonlySet<string>) => {
      const landed: string[] = [];
      const failed: string[] = [];
      // One after another: each has the whole connection, and one message.
      for (const path of paths) {
        const name = basename(path);
        await putFile(root, dir, path, replace.has(name))
          .then((rel) => landed.push(rel))
          .catch((err) => failed.push(`${name}: ${errorText(err)}`));
      }
      if (failed.length > 0) {
        const title = failed.length === 1 ? "Couldn't upload a file" : `Couldn't upload ${failed.length} files`;
        toast.error(title, { description: failed.join("\n") });
      }
      if (landed.length === 0) return;
      if (dir) expandDirs([...ancestorsOf(dir), dir]);
      await load(dir);
      setArrived(landed);
    },
    [root, load, expandDirs],
  );

  const send = useCallback(
    async (dir: string, paths: string[]) => {
      if (paths.length === 0) return;
      try {
        const blocked = await putBlocked(root);
        if (blocked) return void toast.error(blocked);
        const taken = await takenNames({ root, dir, paths });
        if (taken.length > 0) return setQuestion({ dir, paths, taken });
      } catch (err) {
        return void toast.error(`Couldn't upload: ${errorText(err)}`);
      }
      void put(dir, paths, new Set());
    },
    [root, put],
  );

  const pick = useCallback(
    async (dir: string) => {
      if (picking.current) return;
      picking.current = true;
      try {
        const blocked = await putBlocked(root);
        if (blocked) return void toast.error(blocked);
        const paths = ((await PickFiles()) ?? []) as string[];
        void send(dir, paths);
      } catch (err) {
        toast.error(`Couldn't open the file dialog: ${errorText(err)}`);
      } finally {
        picking.current = false;
      }
    },
    [root, send],
  );

  const answer = useCallback(
    (choice: "replace" | "skip" | "cancel") => {
      setQuestion(null);
      if (!question || choice === "cancel") return;
      const taken = new Set(question.taken);
      if (choice === "replace") return void put(question.dir, question.paths, taken);
      void put(question.dir, question.paths.filter((path) => !taken.has(basename(path))), new Set());
    },
    [question, put],
  );

  return {
    arrived,
    question,
    pick: (dir) => void pick(dir),
    send: (dir, paths) => void send(dir, paths),
    answer,
  };
}
