//! What `lpm todo` takes.

use clap::{Args, Subcommand};

#[derive(Subcommand)]
pub enum Command {
    #[command(
        about = "List the current project's to-dos, or every project's outside one",
        visible_alias = "ls"
    )]
    List(ListArgs),
    #[command(about = "Print a to-do's whole text")]
    Show {
        id: String,
        #[arg(long)]
        json: bool,
    },
    #[command(about = "Write down a to-do for the current project")]
    Add {
        #[arg(help = "What to do. The first line is its title; - reads it from stdin")]
        text: String,
        #[command(flatten)]
        place: Place,
        #[arg(
            long,
            value_name = "DAY",
            help = "Keep it in Later until this day: 2026-12-29, \"dec 29\", tomorrow, monday, 3d, 2w"
        )]
        on: Option<String>,
        #[arg(long)]
        json: bool,
    },
    #[command(about = "Change a to-do's text, project or day")]
    Edit {
        id: String,
        #[arg(long, help = "The new text; - reads it from stdin")]
        text: Option<String>,
        #[command(flatten)]
        place: Place,
        #[arg(
            long,
            value_name = "DAY",
            help = "The day it waits for, or any for none"
        )]
        on: Option<String>,
        #[arg(long)]
        json: bool,
    },
    #[command(about = "Mark to-dos done")]
    Done {
        #[arg(required = true, value_name = "ID")]
        ids: Vec<String>,
        #[arg(long)]
        json: bool,
    },
    #[command(about = "Put done or reviewed to-dos back to be done")]
    Reopen {
        #[arg(required = true, value_name = "ID")]
        ids: Vec<String>,
        #[arg(long)]
        json: bool,
    },
    #[command(about = "Change a waiting to-do's place in the list")]
    Move {
        id: String,
        #[command(flatten)]
        to: MoveTo,
        #[arg(long)]
        json: bool,
    },
    #[command(
        about = "Start an agent on a to-do in a new terminal tab, or hand it to a tab that's open"
    )]
    Run {
        id: String,
        #[arg(
            long,
            help = "The agent to run it with, such as claude or codex; the first one lpm offers by default"
        )]
        agent: Option<String>,
        #[arg(
            long,
            conflicts_with = "worktree",
            help = "In a duplicate of the project made for it"
        )]
        duplicate: bool,
        #[arg(long, help = "In a Git worktree of the project made for it")]
        worktree: bool,
        #[arg(
            long,
            value_name = "NAME",
            conflicts_with_all = ["agent", "duplicate", "worktree"],
            help = "In an open agent tab of its project, by the tab's name or id: it waits in that tab's prompt box to be read and sent"
        )]
        tab: Option<String>,
        #[arg(
            long,
            requires = "tab",
            help = "With --tab, send it to the tab's agent now"
        )]
        send: bool,
        #[arg(long)]
        json: bool,
    },
    #[command(about = "Delete to-dos", visible_alias = "rm")]
    Remove {
        #[arg(required = true, value_name = "ID")]
        ids: Vec<String>,
        #[arg(long)]
        json: bool,
    },
}

#[derive(Args)]
pub struct ListArgs {
    #[arg(long, short = 'p', conflicts_with_all = ["all", "inbox"])]
    pub project: Option<String>,
    #[arg(long, help = "Every project's, and the Inbox's")]
    pub all: bool,
    #[arg(
        long,
        conflicts_with = "all",
        help = "The ones with no project picked yet"
    )]
    pub inbox: bool,
    #[arg(long, help = "Also the ones done in the last 30 days")]
    pub done: bool,
    #[arg(long)]
    pub json: bool,
}

#[derive(Args)]
pub struct Place {
    #[arg(
        long,
        short = 'p',
        conflicts_with = "inbox",
        help = "The project it's for"
    )]
    pub project: Option<String>,
    #[arg(long, help = "No project yet: the Inbox")]
    pub inbox: bool,
}

#[derive(Args)]
#[group(required = true, multiple = false)]
pub struct MoveTo {
    #[arg(long, help = "To the top of Up next")]
    pub first: bool,
    #[arg(long, help = "To the end")]
    pub last: bool,
    #[arg(long, value_name = "ID")]
    pub before: Option<String>,
    #[arg(long, value_name = "ID")]
    pub after: Option<String>,
}
