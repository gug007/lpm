import { LESSONS, type Lesson } from "./lessons";

// Lessons the footer under each terminal doesn't offer.
export const FOOTER_LEFT_OUT: ReadonlySet<string> = new Set(["kPiPnZyB7J0", "Pzxf6uRMTrc", "eJyedRCZsWs"]);

// What the footer says about every other lesson: a few words for the footer
// itself, its length in seconds as YouTube shows it, and one sentence on what
// it teaches for the card that opens on hover.
const FOOTER: Record<string, { short: string; seconds: number; learn: string }> = {
  "eSthfTnolZg": {
    short: "See every coding agent on one board",
    seconds: 94,
    learn: "Run Claude Code, Codex and other agents in parallel, and see on one board who needs you, who's working and who's done.",
  },
  "voJdyeR5G9k": {
    short: "Let agents log in without your password",
    seconds: 130,
    learn: "Let Claude Code and Codex sign in to sites like Sentry, Linear or GitHub without ever pasting your password into the chat.",
  },
  "THBbxadALVQ": {
    short: "Ask Claude and get a video back",
    seconds: 102,
    learn: "Ask Claude Code a question in the terminal and get the answer back as a short narrated video, right in the chat.",
  },
  "udCe4e3vP3k": {
    short: "Hear Claude Code's answers read aloud",
    seconds: 106,
    learn: "Click Read aloud under Claude Code's reply to hear it, with the sentence and word you're hearing marked.",
  },
  "oTP6osD_7K4": {
    short: "Read Claude Code and Codex as a chat",
    seconds: 134,
    learn: "Switch a Claude Code tab from terminal to chat mid-run, send prompts and answer its questions with a click.",
  },
  "Iwvyw-PbeRI": {
    short: "Keep a copy's ticket and links in the sidebar",
    seconds: 103,
    learn: "Give each project and copy a short About note, with its ticket, Slack thread and pull request one click away in the sidebar.",
  },
  "-NWRB1Qi5Ro": {
    short: "Save to-dos, then hand them to an agent",
    seconds: 125,
    learn: "Save work for later as to-dos, then hand each one to Claude Code or Codex with one click and review what it did.",
  },
  "ArWuXIQ_ddU": {
    short: "Use two Claude accounts with Chrome",
    seconds: 158,
    learn: "Give each Claude account its own Chrome, so a project on your second account can open and test pages too.",
  },
  "EOjNrue4WD8": {
    short: "Put an agent to work with one sentence",
    seconds: 145,
    learn: "Say one sentence, check the short plan, and approve: lpm makes a copy, starts Claude Code in it and sends the task.",
  },
  "4wywPQufylo": {
    short: "Show branch, PR and changes on project rows",
    seconds: 82,
    learn: "Choose what each project row shows: branch, pull request and checks, lines changed, last commit, ports and more.",
  },
  "BSkOBv56AcI": {
    short: "Build mini apps: your own dashboards",
    seconds: 87,
    learn: "Turn your project's data into a page of your own that opens in a tab with one click, and ask Claude Code to build new ones.",
  },
  "wchpqSE2PRg": {
    short: "Generate images in Claude Code and Codex",
    seconds: 146,
    learn: "Have Claude Code and Codex make images with Nano Banana from plain words, and see each one with its model, cost and prompt.",
  },
  "JRf26eXi_ik": {
    short: "Let any agent answer with a video",
    seconds: 147,
    learn: "Let your coding agent answer a prompt with a short narrated video instead of text.",
  },
  "aJLIUPsDN1c": {
    short: "Archive projects and free up disk space",
    seconds: 115,
    learn: "Archive the projects you're done with and free the disk space they hold.",
  },
  "5VWI8ln_zAQ": {
    short: "6 action buttons with live charts",
    seconds: 172,
    learn: "Six action buttons that show a live number and a chart on hover, and how to build one with Claude Code from a single prompt.",
  },
  "MI_GqFpr6ms": {
    short: "Organize your agent skills in folders",
    seconds: 219,
    learn: "Sort a long slash menu of skills into folders, so Claude Code and Codex skills are easy to scan.",
  },
  "GY0USUZz2ZM": {
    short: "Manage Claude Code and Codex skills",
    seconds: 421,
    learn: "Claude Code and Codex read skills from different folders; manage both from one place in lpm.",
  },
  "52ZBcHKb9AA": {
    short: "Let agents work on your other computer",
    seconds: 112,
    learn: "Hand the slow part of a Claude Code session to your other computer, like a full test run, while Claude keeps working.",
  },
  "W0bAReCOh1Y": {
    short: "Switch Claude accounts mid-session",
    seconds: 70,
    learn: "Move a running Claude Code session to another of your Claude accounts without losing the conversation.",
  },
  "a24mYAVAZQU": {
    short: "Keep your computer awake while agents run",
    seconds: 126,
    learn: "Keep your computer awake while Claude Code, Codex or any agent works, then let it sleep a few minutes after the last one finishes.",
  },
  "Kyrp0XHf_70": {
    short: "Run commands from agent output in one click",
    seconds: 82,
    learn: "Run the commands Claude Code and Codex end their answers with, like npm test, in one click instead of copy and paste.",
  },
  "NREK5dZTpj4": {
    short: "Automations that ask before they go on",
    seconds: 136,
    learn: "Let an automation stop and ask you before it makes a call that's yours, then carry on once you answer.",
  },
  "uiOIrquoGwg": {
    short: "Keep agents running with your laptop closed",
    seconds: 107,
    learn: "Close your laptop and Claude Code stops. Run it on a server instead, so your agents keep working.",
  },
  "C2VwywMpLK8": {
    short: "Run Claude Code and Codex on a server",
    seconds: 120,
    learn: "Add a remote Linux server with the address you'd type after ssh, and run Claude Code and Codex on it from lpm.",
  },
  "pxhm-rVTcF8": {
    short: "Share a terminal, opened in any browser",
    seconds: 115,
    learn: "Share a Claude Code tab with anyone: they follow it live in their browser, and type in it once you let them.",
  },
  "PFqMprk44cs": {
    short: "Action buttons that show live info",
    seconds: 119,
    learn: "Make your action buttons show live information right on the button.",
  },
  "qH5J5hdOqYw": {
    short: "Pull Git changes automatically",
    seconds: 128,
    learn: "Let lpm pull your teammates' commits into your local projects by itself.",
  },
  "0sH6QHobYbo": {
    short: "Run Claude Code, Codex, Cursor and more",
    seconds: 80,
    learn: "Claude Code and Codex come built in; add any other agent you run in a terminal as a button in the project header.",
  },
  "2Ov4_0Hu1jQ": {
    short: "Create an automation",
    seconds: 131,
    learn: "Create an automation step by step: an agent that checks a project's code on a schedule and keeps what it found for you.",
  },
  "5r3Rx55xgtk": {
    short: "Switch Claude accounts before a limit",
    seconds: 131,
    learn: "With two Claude subscriptions, let lpm move new sessions to your next account when one nears its 5-hour or weekly limit.",
  },
  "6tiTDB6XynM": {
    short: "Run Claude Code from your iPhone",
    seconds: 172,
    learn: "Run Claude Code on your computer from your iPhone, at home or on cellular, with lpm Link.",
  },
  "7JkFgwb8R2s": {
    short: "Let Claude Code start its own Claude Codes",
    seconds: 113,
    learn: "Have Claude Code try three approaches in three copies, each with its own Claude, then keep the fastest and remove the rest.",
  },
  "4eY0Jik3J8w": {
    short: "Claude Code effort levels, explained",
    seconds: 125,
    learn: "The same prompt at Low, Max and Ultracode, side by side, with each one's time and results compared.",
  },
  "a5VXnVppGp4": {
    short: "Claude writes, Codex reviews",
    seconds: 100,
    learn: "Claude Code writes a change, Codex reviews the diff in the next pane, and Claude Code fixes what Codex found.",
  },
  "Owx2b6s5QDU": {
    short: "Get a sound when an agent is done",
    seconds: 135,
    learn: "Get a sound when Claude Code is done or Codex needs approval, with the tab and sidebar row marked too.",
  },
  "_F_JhurA2vw": {
    short: "Find and resume any past conversation",
    seconds: 123,
    learn: "Find any past Claude Code or Codex conversation by title, branch or search, and pick it up in a new tab.",
  },
  "3kr1qX1dZTo": {
    short: "Resume automatically when a limit resets",
    seconds: 143,
    learn: "Queue a prompt with Send later and it goes out on its own right after your usage limit resets.",
  },
  "exMMrKMddHY": {
    short: "Turn your best prompt into a button",
    seconds: 138,
    learn: "Put your best Claude Code prompt on a header button that can ask a question first and run from a shortcut.",
  },
  "NaX3C4ZYu50": {
    short: "Port in use? See who holds it, free it",
    seconds: 105,
    learn: "See which project or process holds a port before your dev server starts, and free it with one click.",
  },
  "mbOih5HiU7w": {
    short: "Stack action buttons in rows and layers",
    seconds: 159,
    learn: "Too many action buttons? Stack them in rows and layers to keep the header tidy.",
  },
  "052osNYl05U": {
    short: "Review every change before you commit",
    seconds: 99,
    learn: "See every change Claude Code made as a diff next to the terminal, undo a file you don't want and commit the rest.",
  },
  "TosPjfynD5o": {
    short: "Use several Claude Code accounts",
    seconds: 130,
    learn: "Keep a separate login for each Claude account, pick the account per project, and see each one's limits.",
  },
  "n_YupNvB0iM": {
    short: "Show usage limits in Claude's status line",
    seconds: 128,
    learn: "Show how much context is left and how much of your 5-hour and weekly limits you've used, right above the prompt.",
  },
  "DjqD9-ZWjXs": {
    short: "Show usage limits in Codex's status line",
    seconds: 124,
    learn: "See how much context is left and how much of your 5-hour and weekly Codex limits remain, right under the prompt.",
  },
  "dAR_ztnB3pU": {
    short: "Will you run out before the reset?",
    seconds: 105,
    learn: "Watch your Claude Code and Codex usage and see whether you'll run out before the limit resets.",
  },
  "EPKvt3N4mq0": {
    short: "Copy a project with .env and node_modules",
    seconds: 141,
    learn: "Copy a project with its .env files, node_modules and uncommitted work, which a Git worktree leaves behind.",
  },
  "CeCJYMt6c_c": {
    short: "A tour of the prompt box",
    seconds: 198,
    learn: "Mention files with @, dictate, rewrite with AI, keep drafts, recall history, fork sessions and pick a model.",
  },
  "CIg-rOI1rR4": {
    short: "Run agents in parallel in project copies",
    seconds: 112,
    learn: "Duplicate a project into copies, give each its own agent and task, and watch them work side by side.",
  },
  "vxMuocYi-OE": {
    short: "Run only the services you need",
    seconds: 109,
    learn: "Save the services you use every day as a profile, and switch a running project between profiles with one click.",
  },
  "N2aFWV_dYqI": {
    short: "Turn any command into a button",
    seconds: 141,
    learn: "Turn any command you keep typing into a one-click button.",
  },
  "IBuykjB50pQ": {
    short: "Edit and add services",
    seconds: 129,
    learn: "Edit the service lpm made from your dev command, set its port, and add more services next to it.",
  },
  "-QsKc192DJ4": {
    short: "Start and stop your dev server",
    seconds: 111,
    learn: "Start your dev server with one click and stop it with the same button, with no config to write.",
  },
  "AWd3UbKqCSI": {
    short: "Add a project from a folder or Git",
    seconds: 129,
    learn: "Add a project by opening a folder or cloning a Git repository, ready to start Claude Code or Codex in it.",
  },
  "hM9ArXSLITo": {
    short: "lpm in 3 minutes",
    seconds: 199,
    learn: "A three-minute tour of running your dev servers and AI coding agents like Claude Code and Codex in one window.",
  },
  "S0NgdCHmof8": {
    short: "Keep .env the same on every computer",
    seconds: 98,
    learn: "Keep .env files, local config and certificates the same on every computer, since Git leaves them behind.",
  },
};

export const FOOTER_SHORT_MAX = 45;
export const FOOTER_LEARN_MAX = 140;

export interface FooterLesson extends Lesson {
  short: string;
  seconds: number;
  learn: string;
}

export const FOOTER_LESSONS: readonly FooterLesson[] = LESSONS.flatMap((lesson) => {
  const footer = FOOTER[lesson.id];
  return footer ? [{ ...lesson, ...footer }] : [];
});

/** "1:47". */
export function lessonLength(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
