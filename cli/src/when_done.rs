//! `lpm when-done <tab>[,<tab>…] <prompt>` — queue a prompt for the tab this runs
//! in, sent once the other tabs' agents finish their turns. The running app keeps it in
//! Send later, so the agent asking can end its turn instead of waiting in it.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::statussock::hex_encode;
use crate::tabreply::{self, Tab};
use crate::util::print_json;
use serde::Deserialize;
use serde_json::json;

pub struct Args<'a> {
    pub tab: &'a str,
    pub prompt: &'a str,
    pub project: Option<&'a str>,
    pub json: bool,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Reply {
    ok: bool,
    result: String,
    name: String,
    project: String,
    error: String,
    /// The one of several tabs a refusal is about.
    wanted: String,
    tabs: Vec<Tab>,
    waits_on: Vec<Waited>,
}

/// One of several tabs the prompt waits on.
#[derive(Deserialize, Default)]
#[serde(default)]
struct Waited {
    tab: String,
    name: String,
    state: String,
}

pub fn run(ctx: &Ctx, args: &Args) -> Result<(), RunError> {
    let tab = args.tab.trim();
    let prompt = args.prompt.trim();
    if tab.is_empty() || prompt.is_empty() {
        return Err(RunError::NotFound(
            "usage: lpm when-done <tab>[,<tab>…] <prompt> — each tab's id, as `lpm status` prints it, or its name in the tab strip"
                .into(),
        ));
    }
    let pane = std::env::var("LPM_PANE_ID").unwrap_or_default();
    if pane.is_empty() {
        return Err(RunError::NotFound(NOT_IN_TAB.into()));
    }
    control::require_app(ctx)?;
    let project = match args.project {
        Some(name) => resolve_status_target(ctx, Some(name))?,
        None => std::env::var("LPM_PROJECT_NAME").unwrap_or_default(),
    };
    let request = json!({
        "tab": tab,
        "tabs": split(tab),
        "project": project,
        "named": args.project.is_some(),
        "pane": pane,
        "text": prompt,
    });
    let line = format!("when_done --request-hex={}", hex_encode(&request.to_string()));
    let reply = control::parse_json(&control::send_within(ctx, &line, control::SSH_REPLY)?)?;
    let said: Reply = serde_json::from_value(reply.clone()).unwrap_or_default();
    if said.ok {
        if args.json {
            print_json(&reply);
        } else {
            println!("{}", done_text(&said));
        }
        return Ok(());
    }
    let wanted = if said.wanted.is_empty() { tab } else { &said.wanted };
    let error = refusal(&said, wanted, &project);
    if args.json {
        print_json(&tabreply::with_error(reply, error.message()));
    }
    Err(error)
}

const NOT_IN_TAB: &str = "`lpm when-done` queues the prompt for the tab it's run from, and this isn't an lpm tab";

/// The tabs named, when it is several.
fn split(tab: &str) -> Vec<&str> {
    let tabs: Vec<&str> = tab.split(',').map(str::trim).filter(|tab| !tab.is_empty()).collect();
    if tabs.len() > 1 { tabs } else { Vec::new() }
}

fn done_text(said: &Reply) -> String {
    let all = said.waits_on.len();
    match said.result.as_str() {
        "idle" if all > 1 => format!(
            "{} is working on anything, so there's nothing to wait for: go ahead now",
            if all == 2 { "neither".into() } else { format!("none of the {all}") }
        ),
        _ if all > 1 => format!(
            "queued: lpm sends you the prompt once, when {} have finished their turns:\n{}\
             End your turn now; don't wait for them",
            if all == 2 { "both".into() } else { format!("all {all}") },
            rows(&said.waits_on)
        ),
        "idle" => format!(
            "{:?} isn't working on anything, so there's nothing to wait for: go ahead now",
            said.name
        ),
        _ => format!(
            "queued: lpm sends you the prompt once {:?} finishes its turn. End your turn now; don't wait for it",
            said.name
        ),
    }
}

fn rows(waited: &[Waited]) -> String {
    let widest = |cell: fn(&Waited) -> &str| waited.iter().map(|w| cell(w).chars().count()).max().unwrap_or(0);
    let (tab_w, name_w) = (widest(|w| &w.tab), widest(|w| &w.name));
    waited
        .iter()
        .map(|w| {
            let state = match w.state.as_str() {
                "asking" => "waiting for an answer",
                state => state,
            };
            format!("  {:<tab_w$}  {:<name_w$}  {state}\n", w.tab, w.name)
        })
        .collect()
}

/// Why nothing was queued. A tab that can't be told is a usage error (exit 2),
/// as for every command that takes a name; one lpm won't wait on is exit 1.
fn refusal(said: &Reply, wanted: &str, project: &str) -> RunError {
    let place = config::status_group_label(if said.project.is_empty() {
        project
    } else {
        &said.project
    });
    match said.result.as_str() {
        "own" => RunError::Internal(format!(
            "{:?} is the tab you're in; lpm can't send you a prompt when your own turn ends this way",
            said.name
        )),
        "noAgent" => RunError::Internal(format!(
            "no agent runs in {:?}, so there's no turn to wait for",
            said.name
        )),
        "notInTab" => RunError::NotFound(NOT_IN_TAB.into()),
        "empty" => RunError::NotFound("the prompt is empty".into()),
        "failed" => RunError::Internal(format!("not queued: {}", said.error)),
        result => tabreply::unknown_tab(result, wanted, place, &said.tabs, "name"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn said(reply: Value) -> Reply {
        serde_json::from_value(reply).unwrap()
    }

    #[test]
    fn a_queued_prompt_tells_the_agent_to_end_its_turn() {
        let text = done_text(&said(json!({ "ok": true, "result": "queued", "name": "builder" })));
        assert!(text.contains("\"builder\" finishes its turn"));
        assert!(text.contains("End your turn now"));
    }

    #[test]
    fn an_idle_tab_means_doing_it_now() {
        let text = done_text(&said(json!({ "ok": true, "result": "idle", "name": "builder" })));
        assert!(text.contains("go ahead now"));
    }

    #[test]
    fn several_tabs_are_listed_with_what_each_is_doing() {
        let waits = |result: &str| {
            said(json!({ "ok": true, "result": result, "waitsOn": [
                { "tab": "saas-app-3", "name": "API tests", "state": "working" },
                { "tab": "saas-app-5", "name": "Checkout flow", "state": "asking" },
                { "tab": "saas-app-7", "name": "Search page", "state": "finished" },
            ] }))
        };
        assert_eq!(
            done_text(&waits("queued")),
            "queued: lpm sends you the prompt once, when all 3 have finished their turns:\n  \
             saas-app-3  API tests      working\n  \
             saas-app-5  Checkout flow  waiting for an answer\n  \
             saas-app-7  Search page    finished\n\
             End your turn now; don't wait for them"
        );
        assert!(done_text(&waits("idle")).starts_with("none of the 3 is working"));
    }

    #[test]
    fn tabs_are_split_at_commas_only_when_there_are_several() {
        assert_eq!(split("a-1, API tests,a-3"), ["a-1", "API tests", "a-3"]);
        assert!(split("a-1").is_empty() && split("a-1,").is_empty());
    }

    #[test]
    fn an_unknown_tab_lists_the_open_ones_as_a_usage_error() {
        let reply = said(json!({
            "ok": false,
            "result": "notFound",
            "project": "lpm",
            "tabs": [{ "tab": "lpm-1", "name": "builder" }],
        }));
        let error = refusal(&reply, "buidler", "lpm");
        assert_eq!(error.code(), 2);
        assert!(error.message().contains("lpm-1  builder"));
    }

    #[test]
    fn a_tab_without_an_agent_is_refused() {
        let reply = said(json!({ "ok": false, "result": "noAgent", "name": "zsh" }));
        assert_eq!(refusal(&reply, "zsh", "lpm").code(), 1);
    }
}
