//! `lpm pair` and `lpm connections` — bring a machine online as a host that
//! another machine can drive, and inspect what it's connected to.
//!
//! This is the headless path. On a Mac you do it under + above your projects →
//! Another computer; a Linux host running under Xvfb has the same app and the
//! same screen, just nobody to click it. Both routes call the app's one pairing
//! primitive, so the invite, the single-use code, and the pinned TLS identity are
//! minted identically.

use crate::config::Ctx;
use crate::control;
use crate::error::RunError;
use crate::peerstate::{self, PeerState};
use crate::statussock::quote_arg;
use crate::style::Style;
use crate::term;
use serde_json::Value;

/// Mint a single-use invite (or withdraw the outstanding one). Printing the
/// invite string is the whole point: it carries address, port, code, and the TLS
/// fingerprint as one token to paste into the other machine's Another computer
/// screen.
pub fn run(
    ctx: &Ctx,
    cancel: bool,
    lan: bool,
    bind: Option<&str>,
    json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let command = if cancel {
        "peer_pair --cancel".to_string()
    } else if let Some(addr) = bind {
        format!("peer_pair --bind={}", quote_arg(addr))
    } else if lan {
        "peer_pair --lan".to_string()
    } else {
        "peer_pair".to_string()
    };
    let reply = control::send_command(ctx, &command).map_err(refused_address)?;
    let value = control::parse_json(&reply)?;

    if json {
        println!("{value}");
        return Ok(());
    }
    if cancel {
        println!("Pairing code withdrawn.");
        if let Some(note) = value["allowControl"].as_bool().map(control_note) {
            println!("{note}");
        }
        return Ok(());
    }

    let invite = value.get("invite").and_then(Value::as_str).unwrap_or("");
    let code = value.get("code").and_then(Value::as_str).unwrap_or("");
    let port = value.get("port").and_then(Value::as_u64).unwrap_or(0);
    let hosts: Vec<&str> = value
        .get("hosts")
        .and_then(Value::as_array)
        .map(|a| a.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default();

    let flagged = bind.or(lan.then_some("0.0.0.0")).map(String::from);
    let listening = flagged.or_else(|| listening_on(ctx)).unwrap_or_default();
    let note = listening_note(&listening);
    if note.is_none() {
        eprintln!("{}", tunnel_note(&term::stderr_style(), &value["bindAddresses"]));
    }

    println!("{invite}");
    println!();
    println!("Paste that into lpm on the machine that will drive this one:");
    println!("click + above your projects, then Another computer.");
    println!("It works once, within 10 minutes.");
    if let Some(note) = note {
        println!();
        println!("{note}");
    }
    println!();
    println!("  code       {code}");
    println!("  port       {port}");
    println!("  addresses  {}", hosts.join(", "));
    if hosts.is_empty() {
        println!();
        println!("No reachable address was found. If this machine is only reachable over a");
        println!("tunnel or a private network, pair over that address instead.");
    }
    Ok(())
}

/// How a cancel left Allow control: off again when that code is what turned it on.
fn control_note(on: bool) -> &'static str {
    if on {
        "Allow control is still on."
    } else {
        "Allow control is off."
    }
}

fn refused_address(error: RunError) -> RunError {
    match error {
        RunError::Internal(msg) if msg.starts_with("can't listen on ") => RunError::NotFound(
            format!("{msg}\npass --bind <address> with one it has, or --lan for every interface"),
        ),
        error => error,
    }
}

/// The address the host listens on now. A pair without --lan or --bind keeps
/// the one set before, and Another computer in the app sets every interface.
fn listening_on(ctx: &Ctx) -> Option<String> {
    let reply = control::send_command(ctx, "peer_state").ok()?;
    let state = control::parse_json(&reply).ok()?;
    state["host"]["bindAddress"].as_str().map(String::from)
}

/// None when it's this machine alone, which `tunnel_note` says first.
fn listening_note(addr: &str) -> Option<String> {
    Some(match addr {
        "0.0.0.0" => "Listening on every network interface. On a public IP, check the firewall,\n\
or pass --bind <address> to listen on one interface."
            .to_string(),
        "" | "127.0.0.1" | "localhost" => return None,
        addr => format!("Listening on {addr} only."),
    })
}

/// Said before an invite only this machine can use, with the command that makes one
/// for each address the app says it has.
fn tunnel_note(s: &Style, addresses: &Value) -> String {
    let rows: Vec<(String, &str)> = addresses
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|row| {
            let network = match row["network"].as_str()? {
                "tailscale" => "over Tailscale",
                "lan" => "on this network",
                "public" => "on the internet: check the firewall first",
                _ => "",
            };
            Some((format!("lpm pair --bind {}", row["address"].as_str()?), network))
        })
        .collect();
    let mut note = format!(
        "{} lpm listens on this machine only.\nFor another machine to connect directly, ",
        s.yellow("This invite works only through a tunnel:")
    );
    if rows.is_empty() {
        note.push_str("pass --bind <address> with one it can reach.\n");
        return note;
    }
    note.push_str("make it for an address it can reach:\n");
    let width = rows.iter().map(|(command, _)| command.len()).max().unwrap_or(0);
    for (command, network) in rows {
        note.push_str(format!("  {command:width$}    {network}").trim_end());
        note.push('\n');
    }
    note
}

/// What this machine hosts and what it connects to — the Another computer and
/// Server screens as text.
pub fn run_connections(ctx: &Ctx, json: bool) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let value = control::parse_json(&control::send_command(ctx, "peer_state")?)?;

    if json {
        println!("{value}");
        return Ok(());
    }

    let host = value.get("host").cloned().unwrap_or(Value::Null);
    println!("Hosting: {}", hosting_line(&host));

    let devices = host
        .get("devices")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if devices.is_empty() {
        println!("  no machines are paired with this one");
    } else {
        for d in &devices {
            let name = d.get("name").and_then(Value::as_str).unwrap_or("?");
            println!("  {name}{}", platform_suffix(d));
        }
    }

    let peers = value
        .get("peers")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    println!();
    if peers.is_empty() {
        println!("Connected to: nothing");
        return Ok(());
    }
    println!("Connected to:");
    for p in &peers {
        let alias = p.get("alias").and_then(Value::as_str).unwrap_or("?");
        let PeerState { state, next } = peerstate::of(p);
        let version = p.get("version").and_then(Value::as_str).unwrap_or("");
        let version = if version.is_empty() {
            String::new()
        } else {
            format!(" · lpm {version}")
        };
        println!("  {alias}{} — {state}{version}", platform_suffix(p));
        if !next.is_empty() {
            println!("    {next}");
        }
        for line in [agent_files_line(p), agent_run_line(p)]
            .into_iter()
            .flatten()
        {
            println!("    {line}");
        }
    }
    Ok(())
}

/// What a connected computer lets this one's agents copy there (`lpm cp`).
fn agent_files_line(row: &Value) -> Option<String> {
    let flag = |k: &str| row.get(k).and_then(Value::as_bool).unwrap_or(false);
    if !flag("connected") || !flag("supportsAgentFiles") {
        return None;
    }
    let text = |k: &str| row.get(k).and_then(Value::as_str).unwrap_or("");
    let what = match text("agentFiles") {
        "read" => "copy files from it",
        "write" => "copy files to and from it",
        _ => return Some("agents here can't copy files there".to_string()),
    };
    let place = if text("agentScope") == "home" {
        "its home folder and lpm projects"
    } else {
        "its lpm projects"
    };
    Some(format!("agents here may {what}, in {place} (lpm cp)"))
}

/// Whether a connected computer lets this one's agents run commands there.
fn agent_run_line(row: &Value) -> Option<String> {
    let flag = |k: &str| row.get(k).and_then(Value::as_bool).unwrap_or(false);
    if !flag("connected") || !flag("supportsAgentExec") {
        return None;
    }
    Some(if flag("agentRun") {
        "agents here may run commands there, after you allow them (lpm exec --on)".to_string()
    } else {
        "agents here can't run commands there".to_string()
    })
}

/// `lpm connections --activity`: the latest copies and commands agents made
/// between computers.
pub fn run_activity(ctx: &Ctx, json: bool) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let value = control::parse_json(&control::send_command(ctx, "agent_files_log --count=20")?)?;
    if json {
        println!("{value}");
        return Ok(());
    }
    let rows = value.as_array().cloned().unwrap_or_default();
    if rows.is_empty() {
        println!("No agent has copied files or run commands between computers yet.");
        return Ok(());
    }
    for row in &rows {
        println!("{}", activity_line(row));
    }
    Ok(())
}

fn activity_line(row: &Value) -> String {
    let text = |k: &str| row.get(k).and_then(Value::as_str).unwrap_or("");
    let count = crate::util::files_count(row.get("files").and_then(Value::as_u64).unwrap_or(0));
    let when = row
        .get("at")
        .and_then(Value::as_i64)
        .map(|ms| crate::util::relative(ms, crate::util::now_millis()))
        .unwrap_or_default();
    let machine = text("machine");
    let exited = match row.get("code").and_then(Value::as_i64) {
        Some(0) | None => String::new(),
        Some(code) => format!(", exit {code}"),
    };
    let run = text("op") == "run";
    let who = || match (text("agent"), text("project")) {
        ("", "") => "A program outside lpm's terminals".to_string(),
        ("", p) if run => format!("A program in {p}"),
        ("", p) => format!("A command in {p}"),
        (a, "") => a.to_string(),
        (a, p) => format!("{a} in {p}"),
    };
    let what = match (text("side"), text("op")) {
        ("host", "run") => format!("{machine}'s agent ran here: {}{exited}", text("command")),
        ("host", "read") => format!(
            "{machine}'s agent copied {count} from here: {}",
            text("path")
        ),
        ("host", _) => format!("{machine}'s agent copied {count} here: {}", text("path")),
        (_, "run") => format!("{} ran on {machine}: {}{exited}", who(), text("command")),
        _ => format!(
            "{} copied {count} from {} to {}",
            who(),
            text("from"),
            text("to")
        ),
    };
    let failed = match row.get("error").and_then(Value::as_str) {
        Some(e) if !e.is_empty() => format!(" — stopped: {e}"),
        _ => String::new(),
    };
    format!("{when:>8}  {what}{failed}")
}

/// Spell out what a bind address means for who can reach this machine — the two
/// that matter are "nobody without a tunnel" and "anyone who can route here".
fn hosting_line(host: &Value) -> String {
    let flag = |k: &str| host.get(k).and_then(Value::as_bool).unwrap_or(false);
    let port = host.get("port").and_then(Value::as_u64).unwrap_or(0);
    // The address matters more than the port on a server: it's the difference
    // between "reachable over the tailnet" and "answering the open internet",
    // and there's no window here to check it in.
    let bind = host
        .get("bindAddress")
        .and_then(Value::as_str)
        .unwrap_or("127.0.0.1");
    let at = format!("{bind}:{port}{}", reach_hint(bind));
    match (flag("running"), flag("guestsOnly")) {
        (false, _) => "off".to_string(),
        (true, true) => format!("off, but guests of a shared tab can join on {at}"),
        (true, false) => format!("on, {at}"),
    }
}

fn reach_hint(bind: &str) -> &'static str {
    match bind {
        "127.0.0.1" | "localhost" => " (this machine only)",
        "0.0.0.0" => " (every network interface)",
        _ => "",
    }
}

/// Only worth showing when it isn't a Mac — a Linux entry is a headless host, and
/// an entry paired before platforms were reported has nothing to show at all.
fn platform_suffix(row: &Value) -> String {
    match row.get("platform").and_then(Value::as_str).unwrap_or("") {
        "linux" => " (Linux)".to_string(),
        "windows" => " (Windows)".to_string(),
        _ => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_address_this_computer_lacks_is_a_mistake_in_the_command() {
        let refused = |msg: &str| refused_address(RunError::Internal(msg.into()));
        let bad = refused("can't listen on 192.0.2.1: this computer has no such address");
        assert!(matches!(bad, RunError::NotFound(_)));
        assert!(matches!(refused("disk full"), RunError::Internal(_)));
    }

    #[test]
    fn a_cancel_says_whether_others_can_still_ask() {
        assert!(control_note(true).contains("still on"));
        assert_eq!(control_note(false), "Allow control is off.");
    }

    #[test]
    fn the_listening_note_follows_the_address_in_use() {
        let note = |addr| listening_note(addr).unwrap();
        assert!(note("0.0.0.0").starts_with("Listening on every network interface."));
        assert_eq!(note("100.64.0.7"), "Listening on 100.64.0.7 only.");
        for alone in ["", "127.0.0.1", "localhost"] {
            assert_eq!(listening_note(alone), None);
        }
    }

    #[test]
    fn an_invite_for_this_machine_only_names_the_addresses_that_would_work() {
        let plain = Style { on: false };
        let addresses = serde_json::json!([
            { "address": "100.84.12.7", "network": "tailscale" },
            { "address": "192.168.1.20", "network": "lan" },
            { "address": "203.0.113.9", "network": "public" },
        ]);
        assert_eq!(
            tunnel_note(&plain, &addresses),
            "This invite works only through a tunnel: lpm listens on this machine only.\n\
             For another machine to connect directly, make it for an address it can reach:\n  \
             lpm pair --bind 100.84.12.7     over Tailscale\n  \
             lpm pair --bind 192.168.1.20    on this network\n  \
             lpm pair --bind 203.0.113.9     on the internet: check the firewall first\n"
        );
        let none = tunnel_note(&plain, &Value::Null);
        assert!(none.ends_with("directly, pass --bind <address> with one it can reach.\n"));
        assert!(tunnel_note(&Style { on: true }, &addresses).starts_with("\x1b[33mThis invite"));
    }

    #[test]
    fn a_connected_computer_says_what_agents_may_copy() {
        let row = |files: &str, scope: &str| {
            serde_json::json!({ "connected": true, "supportsAgentFiles": true,
                "agentFiles": files, "agentScope": scope })
        };
        assert_eq!(
            agent_files_line(&row("off", "projects")).unwrap(),
            "agents here can't copy files there"
        );
        assert_eq!(
            agent_files_line(&row("write", "home")).unwrap(),
            "agents here may copy files to and from it, in its home folder and lpm projects (lpm cp)"
        );
        let old = serde_json::json!({ "connected": true });
        assert!(agent_files_line(&old).is_none());
    }

    #[test]
    fn activity_names_who_copied_what() {
        let asked = serde_json::json!({ "side": "asked", "agent": "Claude", "project": "lpm",
            "files": 1, "from": "mini:/k/a.jks", "to": "/Users/me/keys/a.jks" });
        assert!(activity_line(&asked)
            .ends_with("Claude in lpm copied 1 file from mini:/k/a.jks to /Users/me/keys/a.jks"));
        let outside = serde_json::json!({ "side": "asked", "files": 1, "from": "a", "to": "b" });
        assert!(activity_line(&outside)
            .ends_with("A program outside lpm's terminals copied 1 file from a to b"));
        let served = serde_json::json!({ "side": "host", "op": "write", "machine": "Studio",
            "files": 2, "path": "/x" });
        assert!(activity_line(&served).ends_with("Studio's agent copied 2 files here: /x"));
        let ran = serde_json::json!({ "side": "asked", "op": "run", "agent": "Codex",
            "project": "app", "machine": "Studio", "command": "npm test", "code": 1 });
        assert!(activity_line(&ran).ends_with("Codex in app ran on Studio: npm test, exit 1"));
        let ran_here = serde_json::json!({ "side": "host", "op": "run", "machine": "Laptop",
            "command": "ls", "code": 0 });
        assert!(activity_line(&ran_here).ends_with("Laptop's agent ran here: ls"));
        let plain = serde_json::json!({ "side": "asked", "op": "run", "project": "app",
            "machine": "Studio", "command": "ls" });
        assert!(activity_line(&plain).ends_with("A program in app ran on Studio: ls"));
    }

    #[test]
    fn a_connected_computer_says_whether_agents_may_run_commands() {
        let row = |run: bool| serde_json::json!({ "connected": true, "supportsAgentExec": true, "agentRun": run });
        assert_eq!(
            agent_run_line(&row(true)).unwrap(),
            "agents here may run commands there, after you allow them (lpm exec --on)"
        );
        assert_eq!(
            agent_run_line(&row(false)).unwrap(),
            "agents here can't run commands there"
        );
        assert!(agent_run_line(&serde_json::json!({ "connected": true })).is_none());
    }

    #[test]
    fn linux_rows_are_marked_and_macs_are_not() {
        assert_eq!(
            platform_suffix(&serde_json::json!({"platform": "linux"})),
            " (Linux)"
        );
        assert_eq!(
            platform_suffix(&serde_json::json!({"platform": "macos"})),
            ""
        );
        // Paired before hosts reported a platform: say nothing rather than guess.
        assert_eq!(platform_suffix(&serde_json::json!({})), "");
    }

    // A shared tab keeps the listener up with control off; saying "on" would
    // claim paired machines can connect.
    #[test]
    fn a_listener_up_only_for_a_shared_tab_reads_as_off() {
        let host = serde_json::json!({
            "running": true, "guestsOnly": true, "port": 8766, "bindAddress": "0.0.0.0",
        });
        assert_eq!(
            hosting_line(&host),
            "off, but guests of a shared tab can join on 0.0.0.0:8766 (every network interface)"
        );
        let host = serde_json::json!({ "running": true, "port": 8766, "bindAddress": "127.0.0.1" });
        assert_eq!(
            hosting_line(&host),
            "on, 127.0.0.1:8766 (this machine only)"
        );
        assert_eq!(hosting_line(&serde_json::json!({})), "off");
    }

    #[test]
    fn windows_rows_are_marked() {
        assert_eq!(
            platform_suffix(&serde_json::json!({"platform": "windows"})),
            " (Windows)"
        );
    }
}
