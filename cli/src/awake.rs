//! `lpm awake [agents|on|off|<time>|<HH:MM>|+<time>] [--then <time>] [--json]` —
//! keep this machine awake through the running app, as its Keep awake menu
//! does: while agents work and for a while after the last one finishes, for a
//! set time or until a time of day, or until turned off. `+<time>` adds to the
//! time left. With no argument it says what is on now.

use crate::config::Ctx;
use crate::control;
use crate::error::RunError;
use crate::style::Style;
use crate::util::print_json;
use serde_json::Value;

pub fn run(
    ctx: &Ctx,
    what: Option<&str>,
    then: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let line = command_line(what, then)?;
    let state = control::parse_json(&control::send_command(ctx, &line)?)?;
    if as_json {
        print_json(&state);
    } else {
        let style = crate::term::stdout_style();
        println!("{}", describe(&style, &state));
    }
    Ok(())
}

fn command_line(what: Option<&str>, then: Option<&str>) -> Result<String, RunError> {
    let mut line = match what {
        None => "keep_awake".to_string(),
        Some("agents") => "keep_awake agents".to_string(),
        Some("on") => "keep_awake always".to_string(),
        Some("off") => "keep_awake off".to_string(),
        Some(time) => match time.strip_prefix('+') {
            Some(more) => format!("keep_awake extend {}", minutes(more)?),
            None if time.contains(':') => format!("keep_awake until {}", clock_time(time)?),
            None => format!("keep_awake timed {}", minutes(time)?),
        },
    };
    if let Some(then) = then {
        line.push_str(&format!(" --tail {}", minutes_or_zero(then)?));
    }
    Ok(line)
}

/// The longest the app stays awake for: 99 h 59 min.
const MAX_MINUTES: u64 = 99 * 60 + 59;

/// `90`, `90m`, `2h`, `1h30m` → minutes.
fn minutes(text: &str) -> Result<u64, RunError> {
    match minutes_or_zero(text)? {
        0 => Err(usage(text)),
        total @ 1..=MAX_MINUTES => Ok(total),
        _ => Err(RunError::NotFound(format!(
            "\"{text}\" is too long: the most is 99h59m. Use `lpm awake on` to stay awake until turned off"
        ))),
    }
}

fn minutes_or_zero(text: &str) -> Result<u64, RunError> {
    let text = text.trim().to_ascii_lowercase();
    if let Ok(bare) = text.parse::<u64>() {
        return Ok(bare);
    }
    let (hours, rest) = match text.split_once('h') {
        Some((h, rest)) => (h.parse::<u64>().map_err(|_| usage(&text))?, rest),
        None => (0, text.as_str()),
    };
    let mins = match rest.strip_suffix('m') {
        Some(m) if !m.is_empty() => m.parse::<u64>().map_err(|_| usage(&text))?,
        None if rest.is_empty() => 0,
        _ => return Err(usage(&text)),
    };
    hours
        .checked_mul(60)
        .and_then(|m| m.checked_add(mins))
        .ok_or_else(|| usage(&text))
}

/// `18:00` or `9:30`, as the app reads it: the next time the clock shows it.
fn clock_time(text: &str) -> Result<String, RunError> {
    let text = text.trim();
    let (hours, mins) = text.split_once(':').ok_or_else(|| usage(text))?;
    let fits = |part: &str, max: u32, width: std::ops::RangeInclusive<usize>| {
        width.contains(&part.len()) && part.parse::<u32>().is_ok_and(|n| n <= max)
    };
    if fits(hours, 23, 1..=2) && fits(mins, 59, 2..=2) {
        Ok(text.to_string())
    } else {
        Err(usage(text))
    }
}

fn usage(text: &str) -> RunError {
    RunError::NotFound(format!(
        "\"{text}\" isn't a time — use agents, on, off, a time such as 45m, 2h or 1h30m, a time of day such as 18:00, or +1h to add an hour"
    ))
}

fn span(ms: i64) -> String {
    let mins = (ms.max(0) + 59_999) / 60_000;
    match (mins / 60, mins % 60) {
        (0, m) => format!("{m} min"),
        (h, 0) => format!("{h} h"),
        (h, m) => format!("{h} h {m} min"),
    }
}

fn agent_count(n: i64) -> String {
    format!("{n} agent{}", if n == 1 { "" } else { "s" })
}

fn waits(n: i64) -> String {
    format!(
        "{} {} for you",
        agent_count(n),
        if n == 1 { "waits" } else { "wait" }
    )
}

/// The agents that hold it: those at work, and `waiting` ones among them.
fn holding(agents: i64, waiting: i64) -> String {
    match (agents - waiting, waiting) {
        (working, 0) => format!("{} working", agent_count(working)),
        (0, _) => waits(waiting),
        (working, _) => format!(
            "{} working, {waiting} waiting for you",
            agent_count(working)
        ),
    }
}

/// What keeps it awake though Keep awake is off: a tab it shares, or the switch
/// under Mobile devices in Settings.
fn held_for(state: &Value) -> Option<&'static str> {
    let text = |k: &str| state.get(k).and_then(Value::as_str);
    if state["sharing"] == true && text("power") == Some("awake") {
        return Some("a shared tab");
    }
    match text("reach")? {
        "phones" => Some("remote control"),
        "computers" => Some("Allow control"),
        _ => None,
    }
}

fn describe(style: &Style, state: &Value) -> String {
    let text = |k: &str| state.get(k).and_then(Value::as_str).unwrap_or_default();
    let num = |k: &str| state.get(k).and_then(Value::as_i64).unwrap_or(0);
    if state.get("supported").and_then(Value::as_bool) == Some(false) {
        return "Keep awake isn't available on this computer.".into();
    }
    let ends_in = state.get("endsIn").and_then(Value::as_i64);
    let on = |k: &str| state.get(k).and_then(Value::as_bool) == Some(true);
    let agents = num("agents");
    let waiting = num("waiting");
    let after = if on("sleepAfter") { ", then sleep" } else { "" };
    let while_agents = style.green("Awake while agents work:");
    let line = match text("mode") {
        "agents" if agents > 0 => format!(
            "{} {}, then {} more{after}.",
            while_agents,
            holding(agents, if on("countWaiting") { waiting } else { 0 }),
            span(num("tailMinutes") * 60_000)
        ),
        "agents" => match ends_in {
            Some(ms) => format!(
                "{} {}; it {} in {}.",
                while_agents,
                if waiting > 0 {
                    waits(waiting)
                } else {
                    "agents finished".into()
                },
                if on("sleepAfter") {
                    "goes to sleep"
                } else {
                    "can sleep"
                },
                span(ms)
            ),
            None => format!(
                "{} no agent is working now.",
                style.bold("Keep awake while agents work:")
            ),
        },
        "timed" => format!(
            "{} {} left{}.",
            style.green("Awake for a set time:"),
            span(ends_in.unwrap_or(0)),
            if on("agentsAfter") {
                ", then while agents work"
            } else {
                ""
            }
        ),
        "always" => style.green("Awake until turned off.").to_string(),
        _ => format!(
            "{} {}.",
            style.bold("Keep awake is off:"),
            match held_for(state) {
                Some(what) => format!("only {what} keeps it awake"),
                None => "it sleeps on its usual schedule".into(),
            }
        ),
    };
    let note = match text("power") {
        "battery" => Some("On battery, so it isn't held awake right now.".to_string()),
        "low" => Some(format!(
            "The battery is at {}% or below, so it isn't held awake right now.",
            num("floor")
        )),
        "failed" => Some("The system wouldn't stay awake. Turn it off and on to try again.".into()),
        _ => None,
    };
    match note {
        Some(note) => format!("{line}\n{}", style.yellow(&note)),
        None => line,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn times_read_as_minutes() {
        assert_eq!(minutes("45").unwrap(), 45);
        assert_eq!(minutes("45m").unwrap(), 45);
        assert_eq!(minutes("2h").unwrap(), 120);
        assert_eq!(minutes("1h30m").unwrap(), 90);
        assert_eq!(minutes("1H30M").unwrap(), 90);
        assert!(minutes("0").is_err());
        assert!(minutes("soon").is_err());
        assert!(minutes("1h30").is_err());
        assert!(minutes("h").is_err());
        assert!(minutes("307445734561825861h").is_err());
        assert_eq!(minutes("99h59m").unwrap(), MAX_MINUTES);
        assert_eq!(minutes("100h").unwrap_err().code(), 2);
    }

    #[test]
    fn each_choice_becomes_one_socket_line() {
        assert_eq!(command_line(None, None).unwrap(), "keep_awake");
        assert_eq!(
            command_line(Some("agents"), Some("10m")).unwrap(),
            "keep_awake agents --tail 10"
        );
        assert_eq!(command_line(Some("on"), None).unwrap(), "keep_awake always");
        assert_eq!(command_line(Some("off"), None).unwrap(), "keep_awake off");
        assert_eq!(
            command_line(Some("1h30m"), None).unwrap(),
            "keep_awake timed 90"
        );
        assert_eq!(
            command_line(None, Some("0")).unwrap(),
            "keep_awake --tail 0"
        );
        assert_eq!(
            command_line(Some("+1h"), None).unwrap(),
            "keep_awake extend 60"
        );
        assert!(command_line(Some("+"), None).is_err());
        assert_eq!(
            command_line(Some("18:00"), None).unwrap(),
            "keep_awake until 18:00"
        );
        assert_eq!(
            command_line(Some("9:30"), None).unwrap(),
            "keep_awake until 9:30"
        );
        for bad in ["24:00", "18:60", "18:5", "+18:00", ":30", "1:2:3"] {
            assert!(command_line(Some(bad), None).is_err(), "{bad}");
        }
    }

    #[test]
    fn describes_each_mode() {
        let style = Style { on: false };
        let working = json!({"supported": true, "mode": "agents", "agents": 2, "tailMinutes": 5, "power": "awake"});
        assert_eq!(
            describe(&style, &working),
            "Awake while agents work: 2 agents working, then 5 min more."
        );
        let tail = json!({"supported": true, "mode": "agents", "agents": 0, "endsIn": 239_000, "power": "awake"});
        assert_eq!(
            describe(&style, &tail),
            "Awake while agents work: agents finished; it can sleep in 4 min."
        );
        let timed =
            json!({"supported": true, "mode": "timed", "endsIn": 82 * 60_000, "power": "awake"});
        assert_eq!(
            describe(&style, &timed),
            "Awake for a set time: 1 h 22 min left."
        );
        let back = json!({"supported": true, "mode": "timed", "endsIn": 3_600_000, "agentsAfter": true, "power": "awake"});
        assert_eq!(
            describe(&style, &back),
            "Awake for a set time: 1 h left, then while agents work."
        );
        let low = json!({"supported": true, "mode": "always", "power": "low", "floor": 20});
        assert_eq!(
            describe(&style, &low),
            "Awake until turned off.\nThe battery is at 20% or below, so it isn't held awake right now."
        );
        let off = json!({"supported": true, "mode": "off", "power": "idle"});
        assert_eq!(
            describe(&style, &off),
            "Keep awake is off: it sleeps on its usual schedule."
        );
    }

    #[test]
    fn tells_waiting_agents_from_those_at_work() {
        let style = Style { on: false };
        let say = |more: Value| {
            let mut state = json!({"supported": true, "mode": "agents", "tailMinutes": 5, "power": "awake", "countWaiting": true});
            for (key, value) in more.as_object().unwrap() {
                state[key] = value.clone();
            }
            describe(&style, &state)
        };
        assert_eq!(
            say(json!({"agents": 3, "waiting": 1, "sleepAfter": true})),
            "Awake while agents work: 2 agents working, 1 waiting for you, then 5 min more, then sleep."
        );
        assert_eq!(
            say(json!({"agents": 1, "waiting": 1})),
            "Awake while agents work: 1 agent waits for you, then 5 min more."
        );
        assert_eq!(
            say(
                json!({"agents": 0, "waiting": 2, "countWaiting": false, "endsIn": 60_000, "sleepAfter": true})
            ),
            "Awake while agents work: 2 agents wait for you; it goes to sleep in 1 min."
        );
    }

    #[test]
    fn off_names_what_still_holds_it() {
        let style = Style { on: false };
        let off = |more: Value| {
            let mut state = json!({"supported": true, "mode": "off", "power": "idle"});
            for (key, value) in more.as_object().unwrap() {
                state[key] = value.clone();
            }
            describe(&style, &state)
        };
        assert_eq!(
            off(json!({"reach": "phones"})),
            "Keep awake is off: only remote control keeps it awake."
        );
        assert_eq!(
            off(json!({"sharing": true, "power": "awake"})),
            "Keep awake is off: only a shared tab keeps it awake."
        );
        assert_eq!(
            off(json!({"sharing": true, "power": "battery", "reach": null}))
                .lines()
                .next(),
            Some("Keep awake is off: it sleeps on its usual schedule.")
        );
    }
}
