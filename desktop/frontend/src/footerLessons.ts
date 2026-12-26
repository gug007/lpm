import { CATALOG_LESSONS, type CatalogLesson } from "./lessonCatalog";

// Lessons the footer under each terminal doesn't offer.
export const FOOTER_LEFT_OUT: ReadonlySet<string> = new Set(["kPiPnZyB7J0", "Pzxf6uRMTrc", "eJyedRCZsWs"]);

// What the footer says about every other lesson, in a few words.
const FOOTER_SHORT: Record<string, string> = {
  "cMpDHIUvYr0": "Turn a wall of text into a short video",
  "xW-XbPxwmZY": "Storage full? Clear out old dev files",
  "wBPfwVvk14Y": "See the time your other computers saved",
  "DN3ofCAi9uk": "Watch the full lpm tutorial",
  "zQoeNveyx-Q": "Found an lpm bug? Your agent can fix it",
  "TfRiVOWrGQo": "Let agents build and test on every computer",
  "5ywd3YtNf8A": "Take agent work from review to done",
  "eSthfTnolZg": "See every coding agent on one board",
  "voJdyeR5G9k": "Let agents log in without your password",
  "THBbxadALVQ": "Ask Claude and get a video back",
  "udCe4e3vP3k": "Hear Claude Code's answers read aloud",
  "oTP6osD_7K4": "Read Claude Code and Codex as a chat",
  "Iwvyw-PbeRI": "Keep a copy's ticket and links in the sidebar",
  "-NWRB1Qi5Ro": "Save to-dos, then hand them to an agent",
  "ArWuXIQ_ddU": "Use two Claude accounts with Chrome",
  "EOjNrue4WD8": "Put an agent to work with one sentence",
  "4wywPQufylo": "Show branch, PR and changes on project rows",
  "BSkOBv56AcI": "Build mini apps: your own dashboards",
  "wchpqSE2PRg": "Generate images in Claude Code and Codex",
  "JRf26eXi_ik": "Let any agent answer with a video",
  "aJLIUPsDN1c": "Archive projects and free up disk space",
  "5VWI8ln_zAQ": "6 action buttons with live charts",
  "MI_GqFpr6ms": "Organize your agent skills in folders",
  "GY0USUZz2ZM": "Manage Claude Code and Codex skills",
  "52ZBcHKb9AA": "Let agents work on your other computer",
  "W0bAReCOh1Y": "Switch Claude accounts mid-session",
  "a24mYAVAZQU": "Keep your computer awake while agents run",
  "Kyrp0XHf_70": "Run commands from agent output in one click",
  "NREK5dZTpj4": "Automations that ask before they go on",
  "uiOIrquoGwg": "Keep agents running with your laptop closed",
  "C2VwywMpLK8": "Run Claude Code and Codex on a server",
  "pxhm-rVTcF8": "Share a terminal, opened in any browser",
  "PFqMprk44cs": "Action buttons that show live info",
  "qH5J5hdOqYw": "Pull Git changes automatically",
  "0sH6QHobYbo": "Run Claude Code, Codex, Cursor and more",
  "2Ov4_0Hu1jQ": "Create an automation",
  "5r3Rx55xgtk": "Switch Claude accounts before a limit",
  "6tiTDB6XynM": "Run Claude Code from your iPhone",
  "7JkFgwb8R2s": "Let Claude Code start its own Claude Codes",
  "4eY0Jik3J8w": "Claude Code effort levels, explained",
  "a5VXnVppGp4": "Claude writes, Codex reviews",
  "Owx2b6s5QDU": "Get a sound when an agent is done",
  "_F_JhurA2vw": "Find and resume any past conversation",
  "3kr1qX1dZTo": "Resume automatically when a limit resets",
  "exMMrKMddHY": "Turn your best prompt into a button",
  "NaX3C4ZYu50": "Port in use? See who holds it, free it",
  "mbOih5HiU7w": "Stack action buttons in rows and layers",
  "052osNYl05U": "Review every change before you commit",
  "TosPjfynD5o": "Use several Claude Code accounts",
  "n_YupNvB0iM": "Show usage limits in Claude's status line",
  "DjqD9-ZWjXs": "Show usage limits in Codex's status line",
  "dAR_ztnB3pU": "Will you run out before the reset?",
  "EPKvt3N4mq0": "Copy a project with .env and node_modules",
  "CeCJYMt6c_c": "A tour of the prompt box",
  "CIg-rOI1rR4": "Run agents in parallel in project copies",
  "vxMuocYi-OE": "Run only the services you need",
  "N2aFWV_dYqI": "Turn any command into a button",
  "IBuykjB50pQ": "Edit and add services",
  "-QsKc192DJ4": "Start and stop your dev server",
  "AWd3UbKqCSI": "Add a project from a folder or Git",
  "hM9ArXSLITo": "lpm in 3 minutes",
  "S0NgdCHmof8": "Keep .env the same on every computer",
};

export const FOOTER_SHORT_MAX = 45;

export interface FooterLesson extends CatalogLesson {
  short: string;
}

export const FOOTER_LESSONS: readonly FooterLesson[] = CATALOG_LESSONS.flatMap((lesson) => {
  const short = FOOTER_SHORT[lesson.id];
  return short ? [{ ...lesson, short }] : [];
});
