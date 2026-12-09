//! `lpm browser` — the project's agent browser: a Chrome on a profile of its own
//! that every agent in the project, its duplicates and its worktrees drives
//! through LPM_BROWSER, or (My Chrome mode) the person's own Chrome profile,
//! reached through the lpm extension. The running app owns it; this asks the app.

use crate::config::Ctx;
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::statussock::hex_encode;
use crate::util::print_json;
use clap::{Subcommand, ValueEnum};
use serde_json::{json, Value};
use std::time::Duration;

/// Starting Chrome can take a while on a cold machine.
const START_WAIT: Duration = Duration::from_secs(40);

#[derive(Subcommand)]
pub enum Command {
    #[command(about = "Show the agent browser's address and whether it's running (the default)")]
    Status,
    #[command(
        about = "Open the agent browser, at URL if given, to sign in to a site agents need",
        long_about = "Open the project's agent browser, at URL if given, and keep it open until you close it. \
Sign in to a site there once and every agent in the project, its duplicates and its worktrees \
uses that sign-in. A URL without a scheme gets https:// (http:// for localhost)."
    )]
    Open { url: Option<String> },
    #[command(about = "Close the agent browser; its sign-ins stay for next time")]
    Stop,
    #[command(about = "Print the address agents connect to: the value of LPM_BROWSER")]
    Url,
    #[command(
        about = "Choose the browser agents use: lpm's own, or your Chrome (my-chrome)",
        long_about = "Choose the browser the project's agents use. `lpm` (the default) is a Chrome on a \
profile of its own that lpm starts. `my-chrome` is your own Chrome profile, signed in as you are \
there, reached through the lpm extension; agents work in a window and tab group of their own and \
never touch your other tabs. LPM_BROWSER keeps the same address either way."
    )]
    Use { mode: Mode },
    #[command(
        about = "Set up the lpm extension for My Chrome mode and show how to add it to Chrome"
    )]
    Extension,
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Mode {
    /// A Chrome on a profile of its own that lpm starts
    Lpm,
    /// Your own Chrome profile, through the lpm extension
    MyChrome,
}

pub fn run(
    ctx: &Ctx,
    command: Option<Command>,
    project: Option<&str>,
    json: bool,
) -> Result<(), RunError> {
    let command = command.unwrap_or(Command::Status);
    let (action, url, mode) = match &command {
        Command::Open { url } => ("open", url.as_deref(), ""),
        Command::Stop => ("stop", None, ""),
        Command::Status | Command::Url => ("status", None, ""),
        Command::Use { mode: Mode::Lpm } => ("use", None, "lpm"),
        Command::Use {
            mode: Mode::MyChrome,
        } => ("use", None, "my-chrome"),
        Command::Extension => ("extension", None, ""),
    };
    control::require_app(ctx)?;
    let project = resolve_status_target(ctx, project)?;
    let request = json!({
        "action": action,
        "project": project,
        "url": url.unwrap_or_default(),
        "mode": mode,
    });
    let line = format!(
        "agent_browser --request-hex={}",
        hex_encode(&request.to_string())
    );
    let reply = control::parse_json(&control::send_within(ctx, &line, START_WAIT)?)?;
    if json {
        print_json(&reply);
    }
    control::agent_ok(&reply, "the app couldn't do that")?;
    if json {
        return Ok(());
    }
    match command {
        Command::Url => println!("{}", text(&reply, "url")),
        Command::Status => print_status(&reply),
        Command::Open { .. } => print_opened(&reply),
        Command::Stop if my_chrome(&reply) => println!(
            "Closed the tabs agents in {} had open in your Chrome.",
            text(&reply, "project")
        ),
        Command::Stop => println!(
            "Closed {}'s agent browser. Its sign-ins stay for next time.",
            text(&reply, "project")
        ),
        Command::Use { mode: Mode::Lpm } => println!(
            "Agents in {} now use lpm's own browser, a Chrome profile of their own.",
            text(&reply, "project")
        ),
        Command::Use {
            mode: Mode::MyChrome,
        } => {
            println!(
                "Agents in {} now use your Chrome, signed in as you, in a window of their own.",
                text(&reply, "project")
            );
            if !connected(&reply) {
                println!();
                print_extension_steps(&reply);
            }
        }
        Command::Extension => print_extension_steps(&reply),
    }
    Ok(())
}

fn my_chrome(reply: &Value) -> bool {
    text(reply, "mode") == "my-chrome"
}

fn connected(reply: &Value) -> bool {
    reply["myChrome"]["connected"].as_bool() == Some(true)
}

fn print_extension_steps(reply: &Value) {
    if connected(reply) {
        let browser = reply["myChrome"]["browser"].as_str().unwrap_or("Chrome");
        println!("The lpm extension is connected ({browser}).");
        return;
    }
    let folder = reply["myChrome"]["extension"].as_str().unwrap_or_default();
    println!("Add the lpm extension once, in the Chrome profile agents should use:");
    println!("  1. Open chrome://extensions in that profile and turn on Developer mode.");
    println!("  2. Click Load unpacked and choose this folder:");
    println!("     {folder}");
    println!("     (In the Mac folder picker, press Cmd+Shift+G and paste the path.)");
    println!("It connects to lpm by itself. A profile used only for work keeps agents away");
    println!("from your personal accounts.");
}

fn text(reply: &Value, key: &str) -> String {
    reply
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

fn print_status(reply: &Value) {
    let project = text(reply, "project");
    if my_chrome(reply) {
        if connected(reply) {
            println!("Agents in {project} use your Chrome, through the lpm extension.");
        } else {
            println!("Agents in {project} use your Chrome, but the lpm extension isn't connected.");
            println!("Open Chrome in the profile that has it, or run `lpm browser extension`.");
        }
        println!("LPM_BROWSER={}", text(reply, "url"));
        return;
    }
    if reply.get("running").and_then(Value::as_bool) == Some(true) {
        println!("{project}'s agent browser is running.");
    } else {
        println!("{project}'s agent browser isn't running. It starts when an agent connects.");
    }
    println!("LPM_BROWSER={}", text(reply, "url"));
    println!("Profile: {}", text(reply, "profile"));
}

fn print_opened(reply: &Value) {
    let project = text(reply, "project");
    if my_chrome(reply) {
        println!("Opened it in {project}'s agent window in your Chrome. Agents in {project} can use that tab.");
        return;
    }
    if reply.get("noScreen").and_then(Value::as_bool) == Some(true) {
        println!(
            "{project}'s agent browser is running without a window, as this computer has no screen. \
Agents can use it, but signing in by hand needs a computer with a screen."
        );
        return;
    }
    println!(
        "Opened {project}'s agent browser. Sign in there, and agents in {project} use that sign-in."
    );
}
