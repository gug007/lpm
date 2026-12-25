import { useState } from "react";
import { addExistingFolder } from "../clone/addExistingFolder";
import { modalErrorTextClass } from "../forms/styles";
import { shortPath } from "../toolkit";

// Under the clone dialog's project name when its folder is already there.
export function CloneFolderTaken({ path }: { path: string }) {
  const [adding, setAdding] = useState(false);
  const add = async () => {
    setAdding(true);
    try {
      await addExistingFolder(path);
    } finally {
      setAdding(false);
    }
  };
  return (
    <p role="alert" className={`mt-1 leading-relaxed ${modalErrorTextClass}`}>
      <span className="break-all font-mono">{shortPath(path)}</span> already exists. Change the name, or{" "}
      <button
        type="button"
        onClick={() => void add()}
        disabled={adding}
        className="font-medium underline underline-offset-2 transition-opacity hover:opacity-80 disabled:opacity-40"
      >
        add that folder as a project
      </button>
      .
    </p>
  );
}
