import { LESSONS, type Lesson } from "./lessons";
import type { LessonTopicId } from "./lessonTopics";

export const LESSON_NAME_MAX = 44;
export const LESSON_LEARN_MAX = 140;

interface CatalogEntry {
  topic: LessonTopicId;
  // What the Lessons page calls it: a few words, where the YouTube title is
  // written to be found in search.
  name: string;
  seconds: number;
  // One sentence on what it teaches.
  learn: string;
}

// What the Lessons page and the footer under each terminal know about every
// lesson beyond its title. The lesson-publish skill prints the entry to add.
const CATALOG: Record<string, CatalogEntry> = {
  "cMpDHIUvYr0": {
    topic: "agents",
    name: "Turn any answer into a video",
    seconds: 126,
    learn: "Click Video before you ask or under an answer you have, pick the quality and depth, and ask about any moment while you watch.",
  },
  "xW-XbPxwmZY": {
    topic: "get-started",
    name: "Free up space when your storage is full",
    seconds: 134,
    learn: "See what Xcode, Docker and node_modules take up, clean what comes back by itself, and have lpm do it again every week.",
  },
  "wBPfwVvk14Y": {
    topic: "devices",
    name: "Make agents faster with your computers",
    seconds: 124,
    learn: "See the time your other computers saved, follow or stop a command on any of them, and choose which ones help your agents.",
  },
  "DN3ofCAi9uk": {
    topic: "get-started",
    name: "The full lpm tutorial",
    seconds: 466,
    learn: "Everything lpm does in one tour: services, agents, six copies from one message, review, automations, other Macs and your phone.",
  },
  "zQoeNveyx-Q": {
    topic: "agents",
    name: "Fix an lpm bug with your own agent",
    seconds: 92,
    learn: "Describe a bug in Support & Feedback, and your own agent finds the cause, fixes it and opens the pull request once you say yes.",
  },
  "TfRiVOWrGQo": {
    topic: "devices",
    name: "Share heavy work between your computers",
    seconds: 143,
    learn: "Let Claude Code and Codex run long tests and builds on your other computers too, so this one stays free.",
  },
  "5ywd3YtNf8A": {
    topic: "agents",
    name: "Take agent work from review to done",
    seconds: 123,
    learn: "See which agent needs you, commit its work with an AI message, push it or merge its pull request, and mark it done.",
  },
  "eSthfTnolZg": {
    topic: "agents",
    name: "See every agent on one board",
    seconds: 94,
    learn: "Run Claude Code, Codex and other agents in parallel, and see on one board who needs you, who's working and who's done.",
  },
  "voJdyeR5G9k": {
    topic: "agents",
    name: "Let agents sign in to websites",
    seconds: 130,
    learn: "Let Claude Code and Codex sign in to sites like Sentry, Linear or GitHub without ever pasting your password into the chat.",
  },
  "kPiPnZyB7J0": {
    topic: "agents",
    name: "See tokens and cost per answer",
    seconds: 118,
    learn: "See how many tokens each Claude Code or Codex answer used and what it would cost, right under the reply.",
  },
  "THBbxadALVQ": {
    topic: "agents",
    name: "Get a video answer in chat",
    seconds: 102,
    learn: "Ask Claude Code a question in the terminal and get the answer back as a short narrated video, right in the chat.",
  },
  "Pzxf6uRMTrc": {
    topic: "devices",
    name: "Answer agents from your Apple Watch",
    seconds: 107,
    learn: "Approve Claude Code's prompts, answer Codex's questions and reply to finished agents from your Apple Watch.",
  },
  "eJyedRCZsWs": {
    topic: "agents",
    name: "Quiet a noisy project",
    seconds: 95,
    learn: "Choose how much each project tells you, mute a noisy one for a while, and give each a sound of its own.",
  },
  "udCe4e3vP3k": {
    topic: "agents",
    name: "Hear an agent's answer read aloud",
    seconds: 106,
    learn: "Click Read aloud under Claude Code's reply to hear it, with the sentence and word you're hearing marked.",
  },
  "oTP6osD_7K4": {
    topic: "agents",
    name: "Read an agent's work as a chat",
    seconds: 134,
    learn: "Switch a Claude Code tab from terminal to chat mid-run, send prompts and answer its questions with a click.",
  },
  "Iwvyw-PbeRI": {
    topic: "get-started",
    name: "Note what each copy is for, with its links",
    seconds: 103,
    learn: "Give each project and copy a short About note, with its ticket, Slack thread and pull request one click away in the sidebar.",
  },
  "-NWRB1Qi5Ro": {
    topic: "agents",
    name: "Save work for later, then run it",
    seconds: 125,
    learn: "Save work for later as to-dos, then hand each one to Claude Code or Codex with one click and review what it did.",
  },
  "ArWuXIQ_ddU": {
    topic: "accounts",
    name: "Chrome on a second account",
    seconds: 158,
    learn: "Give each Claude account its own Chrome, so a project on your second account can open and test pages too.",
  },
  "EOjNrue4WD8": {
    topic: "agents",
    name: "Start an agent with one sentence",
    seconds: 145,
    learn: "Say one sentence, check the short plan, and approve: lpm makes a copy, starts Claude Code in it and sends the task.",
  },
  "4wywPQufylo": {
    topic: "get-started",
    name: "Show branch, PR and changes on each row",
    seconds: 82,
    learn: "Choose what each project row shows: branch, pull request and checks, lines changed, last commit, ports and more.",
  },
  "BSkOBv56AcI": {
    topic: "buttons",
    name: "Open your own dashboard in a tab",
    seconds: 87,
    learn: "Turn your project's data into a page of your own that opens in a tab with one click, and ask Claude Code to build new ones.",
  },
  "wchpqSE2PRg": {
    topic: "agents",
    name: "Make images with Nano Banana",
    seconds: 146,
    learn: "Have Claude Code and Codex make images with Nano Banana from plain words, and see each one with its model, cost and prompt.",
  },
  "JRf26eXi_ik": {
    topic: "agents",
    name: "Get an answer as a video",
    seconds: 147,
    learn: "Let your coding agent answer a prompt with a short narrated video instead of text.",
  },
  "aJLIUPsDN1c": {
    topic: "get-started",
    name: "Archive projects and free disk space",
    seconds: 115,
    learn: "Archive the projects you're done with and free the disk space they hold.",
  },
  "5VWI8ln_zAQ": {
    topic: "buttons",
    name: "Six ideas for charts on your buttons",
    seconds: 172,
    learn: "Six action buttons that show a live number and a chart on hover, and how to build one with Claude Code from a single prompt.",
  },
  "MI_GqFpr6ms": {
    topic: "agents",
    name: "Organize skills in folders",
    seconds: 219,
    learn: "Sort a long slash menu of skills into folders, so Claude Code and Codex skills are easy to scan.",
  },
  "GY0USUZz2ZM": {
    topic: "agents",
    name: "Manage skills in one place",
    seconds: 421,
    learn: "Claude Code and Codex read skills from different folders; manage both from one place in lpm.",
  },
  "52ZBcHKb9AA": {
    topic: "devices",
    name: "Hand work to your other computer",
    seconds: 112,
    learn: "Hand the slow part of a Claude Code session to your other computer, like a full test run, while Claude keeps working.",
  },
  "W0bAReCOh1Y": {
    topic: "accounts",
    name: "Switch accounts mid-session",
    seconds: 70,
    learn: "Move a running Claude Code session to another of your Claude accounts without losing the conversation.",
  },
  "a24mYAVAZQU": {
    topic: "devices",
    name: "Keep your Mac awake while agents run",
    seconds: 126,
    learn: "Keep your computer awake while Claude Code, Codex or any agent works, then let it sleep a few minutes after the last one finishes.",
  },
  "Kyrp0XHf_70": {
    topic: "agents",
    name: "Run an agent's commands in one click",
    seconds: 82,
    learn: "Run the commands Claude Code and Codex end their answers with, like npm test, in one click instead of copy and paste.",
  },
  "NREK5dZTpj4": {
    topic: "automations",
    name: "Automations that ask you first",
    seconds: 136,
    learn: "Let an automation stop and ask you before it makes a call that's yours, then carry on once you answer.",
  },
  "uiOIrquoGwg": {
    topic: "devices",
    name: "Keep agents running with the laptop shut",
    seconds: 107,
    learn: "Close your laptop and Claude Code stops. Run it on a server instead, so your agents keep working.",
  },
  "C2VwywMpLK8": {
    topic: "devices",
    name: "Run agents on a remote server",
    seconds: 120,
    learn: "Add a remote Linux server with the address you'd type after ssh, and run Claude Code and Codex on it from lpm.",
  },
  "pxhm-rVTcF8": {
    topic: "devices",
    name: "Share a terminal in a browser",
    seconds: 115,
    learn: "Share a Claude Code tab with anyone: they follow it live in their browser, and type in it once you let them.",
  },
  "PFqMprk44cs": {
    topic: "buttons",
    name: "Buttons that show live info",
    seconds: 119,
    learn: "Make your action buttons show live information right on the button.",
  },
  "qH5J5hdOqYw": {
    topic: "agents",
    name: "Pull from Git automatically",
    seconds: 128,
    learn: "Let lpm pull your teammates' commits into your local projects by itself.",
  },
  "0sH6QHobYbo": {
    topic: "agents",
    name: "Run any AI coding agent",
    seconds: 80,
    learn: "Claude Code and Codex come built in; add any other agent you run in a terminal as a button in the project header.",
  },
  "2Ov4_0Hu1jQ": {
    topic: "automations",
    name: "Create an automation",
    seconds: 131,
    learn: "Create an automation step by step: an agent that checks a project's code on a schedule and keeps what it found for you.",
  },
  "5r3Rx55xgtk": {
    topic: "accounts",
    name: "Switch accounts before a limit",
    seconds: 131,
    learn: "With two Claude subscriptions, let lpm move new sessions to your next account when one nears its 5-hour or weekly limit.",
  },
  "6tiTDB6XynM": {
    topic: "devices",
    name: "Run Claude Code from your iPhone",
    seconds: 172,
    learn: "Run Claude Code on your computer from your iPhone, at home or on cellular, with lpm Link.",
  },
  "7JkFgwb8R2s": {
    topic: "agents",
    name: "Let Claude Code start its own copies",
    seconds: 113,
    learn: "Have Claude Code try three approaches in three copies, each with its own Claude, then keep the fastest and remove the rest.",
  },
  "4eY0Jik3J8w": {
    topic: "agents",
    name: "Effort levels: Low, Max and Ultracode",
    seconds: 125,
    learn: "The same prompt at Low, Max and Ultracode, side by side, with each one's time and results compared.",
  },
  "a5VXnVppGp4": {
    topic: "agents",
    name: "Claude writes, Codex reviews",
    seconds: 100,
    learn: "Claude Code writes a change, Codex reviews the diff in the next pane, and Claude Code fixes what Codex found.",
  },
  "Owx2b6s5QDU": {
    topic: "agents",
    name: "Get a sound when an agent is done",
    seconds: 135,
    learn: "Get a sound when Claude Code is done or Codex needs approval, with the tab and sidebar row marked too.",
  },
  "_F_JhurA2vw": {
    topic: "agents",
    name: "Find and resume a past conversation",
    seconds: 123,
    learn: "Find any past Claude Code or Codex conversation by title, branch or search, and pick it up in a new tab.",
  },
  "3kr1qX1dZTo": {
    topic: "accounts",
    name: "Send a prompt when your limit resets",
    seconds: 143,
    learn: "Queue a prompt with Send later and it goes out on its own right after your usage limit resets.",
  },
  "exMMrKMddHY": {
    topic: "buttons",
    name: "Turn a prompt into a button",
    seconds: 138,
    learn: "Put your best Claude Code prompt on a header button that can ask a question first and run from a shortcut.",
  },
  "NaX3C4ZYu50": {
    topic: "get-started",
    name: "Free a port that's already in use",
    seconds: 105,
    learn: "See which project or process holds a port before your dev server starts, and free it with one click.",
  },
  "mbOih5HiU7w": {
    topic: "buttons",
    name: "Stack buttons in rows and layers",
    seconds: 159,
    learn: "Too many action buttons? Stack them in rows and layers to keep the header tidy.",
  },
  "052osNYl05U": {
    topic: "agents",
    name: "Review code changes",
    seconds: 99,
    learn: "See every change Claude Code made as a diff next to the terminal, undo a file you don't want and commit the rest.",
  },
  "TosPjfynD5o": {
    topic: "accounts",
    name: "Several Claude Code accounts",
    seconds: 130,
    learn: "Keep a separate login for each Claude account, pick the account per project, and see each one's limits.",
  },
  "n_YupNvB0iM": {
    topic: "accounts",
    name: "Claude Code statusline",
    seconds: 128,
    learn: "Show how much context is left and how much of your 5-hour and weekly limits you've used, right above the prompt.",
  },
  "DjqD9-ZWjXs": {
    topic: "accounts",
    name: "Codex statusline",
    seconds: 124,
    learn: "See how much context is left and how much of your 5-hour and weekly Codex limits remain, right under the prompt.",
  },
  "dAR_ztnB3pU": {
    topic: "accounts",
    name: "Will you run out before the reset?",
    seconds: 105,
    learn: "Watch your Claude Code and Codex usage and see whether you'll run out before the limit resets.",
  },
  "EPKvt3N4mq0": {
    topic: "agents",
    name: "Duplicate a project, .env and all",
    seconds: 141,
    learn: "Copy a project with its .env files, node_modules and uncommitted work, which a Git worktree leaves behind.",
  },
  "CeCJYMt6c_c": {
    topic: "agents",
    name: "Prompt box tour",
    seconds: 198,
    learn: "Mention files with @, dictate, rewrite with AI, keep drafts, recall history, fork sessions and pick a model.",
  },
  "CIg-rOI1rR4": {
    topic: "agents",
    name: "Run agents in parallel copies",
    seconds: 112,
    learn: "Duplicate a project into copies, give each its own agent and task, and watch them work side by side.",
  },
  "vxMuocYi-OE": {
    topic: "get-started",
    name: "Run only the services you need",
    seconds: 109,
    learn: "Save the services you use every day as a profile, and switch a running project between profiles with one click.",
  },
  "N2aFWV_dYqI": {
    topic: "buttons",
    name: "Turn any command into a button",
    seconds: 141,
    learn: "Turn any command you keep typing into a one-click button.",
  },
  "IBuykjB50pQ": {
    topic: "get-started",
    name: "Edit and add services",
    seconds: 129,
    learn: "Edit the service lpm made from your dev command, set its port, and add more services next to it.",
  },
  "-QsKc192DJ4": {
    topic: "get-started",
    name: "Start and stop your dev server",
    seconds: 111,
    learn: "Start your dev server with one click and stop it with the same button, with no config to write.",
  },
  "AWd3UbKqCSI": {
    topic: "get-started",
    name: "Add your first project",
    seconds: 129,
    learn: "Add a project by opening a folder or cloning a Git repository, ready to start Claude Code or Codex in it.",
  },
  "hM9ArXSLITo": {
    topic: "get-started",
    name: "lpm in 3 minutes",
    seconds: 199,
    learn: "A three-minute tour of running your dev servers and AI coding agents like Claude Code and Codex in one window.",
  },
  "S0NgdCHmof8": {
    topic: "devices",
    name: "Sync .env and other ignored files",
    seconds: 98,
    learn: "Keep .env files, local config and certificates the same on every computer, since Git leaves them behind.",
  },
};

export interface CatalogLesson extends Lesson, CatalogEntry {}

export const CATALOG_LESSONS: readonly CatalogLesson[] = LESSONS.flatMap((lesson) => {
  const entry = CATALOG[lesson.id];
  return entry ? [{ ...lesson, ...entry }] : [];
});

/** "1:47". */
export function lessonLength(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function catalogLesson(id: string): CatalogLesson | undefined {
  return CATALOG_LESSONS.find((lesson) => lesson.id === id);
}
