import { X } from "lucide-react";
import { BOX, DialogField } from "./dialog-field";

// The New skill dialog from the picture beside it, drawn as text: shrunk to a
// phone, the picture's own can't be read.
export function DialogOnPhone() {
  return (
    <div className="sm:hidden">
      <p className="sr-only">
        lpm&apos;s New skill dialog, filled in for a skill named deploy-web: a
        bar that lets AI draft the fields, then its name, its folder,
        ~/.claude/skills for Claude Code, who runs it, a description and the
        instructions, with a Create skill button.
      </p>
      <div aria-hidden="true" data-on-dark className="bg-[#141414] p-4 text-left">
        <div className="flex items-center justify-between text-base font-semibold text-white">
          New skill
          <X className="h-[17px] w-[17px] text-[#a3a3a3]" />
        </div>
        <div className={`mt-3 flex items-center justify-between gap-2 ${BOX} pr-[7px] text-[#a3a3a3]`}>
          Describe it and let AI draft the fields
          <span className="shrink-0 rounded-[7px] border border-[#444] px-2.5 py-[3px] text-xs text-white">
            Draft
          </span>
        </div>
        <DialogField label="Name">deploy-web</DialogField>
        <DialogField label="Folder" menu>
          Claude Code
          <span className="block font-mono text-xs text-[#8f8f8f]">~/.claude/skills</span>
        </DialogField>
        <DialogField label="Who runs it" menu>
          Your agent, when it fits
        </DialogField>
        <DialogField label="Description">
          Deploys the web app to staging. Use when the user says deploy,
          release, ship or push it live.
        </DialogField>
        <DialogField label="Instructions">
          <p>1. Build with npm run build, then run ./scripts/deploy.sh staging</p>
          <p>2. Check the staging site loads before saying it shipped</p>
        </DialogField>
        <div className="mt-3.5 flex items-center justify-end gap-4 text-[13px] text-[#d4d4d4]">
          Cancel
          <span className="rounded-lg bg-[#e5e5e5] px-3.5 py-[7px] font-medium text-[#111]">
            Create skill
          </span>
        </div>
      </div>
    </div>
  );
}
