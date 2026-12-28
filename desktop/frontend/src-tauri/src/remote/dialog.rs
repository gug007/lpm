//! The dialog an agent waits on, for a phone's project list: read off the
//! terminal's screen the way the desktop sidebar reads it (SidebarAgentAsk.tsx),
//! and answered with the keys the terminal takes for the option — only while the
//! same report is still waiting and the screen still shows the dialog the phone
//! was shown.
use super::asked::Asked;
use super::{alert_details, uncover, RemoteHub};
use crate::action_exec::clip;
use crate::agent_dialog::{self, AgentDialog, FormAction, McpFormAction};
use crate::rt::AppHandle;
use crate::status::{StatusEntry, StatusStore, STATUS_WAITING};
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{Manager, State};

/// The phone may send `agentDialog`, and `answerAgent` with `action: "pick"`.
pub(super) const FEATURE: &str = "agentDialog";
/// The dialog carries a form's tabs, preview and note, and `answerAgent` takes
/// `action: "form"`.
pub(super) const FORM_FEATURE: &str = "agentDialogForm";
/// The dialog marks its text boxes and "Chat about this", and `answerAgent`
/// takes `action: "input"`.
pub(super) const INPUT_FEATURE: &str = "agentDialogInput";
/// The dialog marks the answers Tab amends, and `answerAgent`'s `input` takes
/// one with words for the agent.
pub(super) const AMEND_FEATURE: &str = "agentDialogAmend";
/// The dialog may be an MCP server's form (`mcpForm`), and `answerAgent` takes
/// `action: "mcpForm"` to fill it in and send it.
pub(super) const MCP_FORM_FEATURE: &str = "agentDialogMcpForm";
/// `agentDialog` with `start` reads the question an agent asks before it starts
/// (trusting the folder), which comes before the hooks that would report it
/// waiting, and `answerAgent`'s `pick` with `start` answers it.
pub(super) const START_FEATURE: &str = "agentDialogStart";

/// The report waiting on `terminal`, if any.
fn waiting(app: &AppHandle, project: &str, terminal: &str) -> Option<StatusEntry> {
    app.state::<Arc<StatusStore>>()
        .list(project)
        .into_iter()
        .find(|e| e.pane_id == terminal && e.value == STATUS_WAITING)
}

/// The dialog `terminal` shows now, at the bottom of its screen.
pub(super) fn on_screen(hub: &RemoteHub, terminal: &str) -> Option<AgentDialog> {
    let mut dialog = hub.on_screen(terminal, agent_dialog::read_grid).flatten()?;
    if let Some(form) = &mut dialog.mcp_form {
        super::mcp_text::complete(terminal, form);
    }
    Some(dialog)
}

/// The dialog `terminal` shows while nothing says its agent waits. A question
/// takes the place of the agent's input box, unless the box holds text: what else
/// reads like one while it is up is a numbered message being written in it, or the
/// answer above it.
fn unreported(hub: &RemoteHub, terminal: &str) -> Option<AgentDialog> {
    let rows = super::agent_screen::on_screen(hub, terminal);
    if crate::agent_rewind::shows_input(&rows) && agent_dialog::above_draft(&rows).is_none() {
        return None;
    }
    on_screen(hub, terminal)
}

/// What Claude's sandbox asks beside the input box, which still takes messages
/// (agent_dialog_sandbox.rs).
fn sandbox_ask(hub: &RemoteHub, terminal: &str) -> Option<AgentDialog> {
    hub.on_screen(terminal, |grid| {
        agent_dialog::read_sandbox_ask(&grid.drawn_rows(), grid.own_cols())
    })
    .flatten()
}

/// Long enough for a window that is drawing to read a screen.
const WINDOW_WAIT: Duration = Duration::from_millis(500);

/// Whether the agent on `terminal` asks something on its screen now. While no
/// screens are kept, as with the phone server off, the window that draws the
/// terminal says (src/conversation/screenAskRequests.ts); false without one.
pub(crate) fn asks_on_screen(app: &AppHandle, terminal: &str) -> bool {
    match kept(app) {
        Some(hub) => asks_now(&hub, terminal),
        None => window_says(app, json!({ "terminalId": terminal })),
    }
}

pub(super) fn asks_now(hub: &RemoteHub, terminal: &str) -> bool {
    unreported(hub, terminal).is_some()
}

/// Whether Claude's sandbox still asks something on `terminal`'s screen.
pub(crate) fn sandbox_asks(app: &AppHandle, terminal: &str) -> bool {
    match kept(app) {
        Some(hub) => sandbox_ask(&hub, terminal).is_some(),
        None => window_says(app, json!({ "terminalId": terminal, "aside": true })),
    }
}

/// Whether it asks something other than `answered` (`asked_on_screen`), which can
/// stay drawn a while after its answer. The window knows what was answered there.
pub(crate) fn asks_anew(app: &AppHandle, terminal: &str, answered: Option<&Asked>) -> bool {
    match kept(app) {
        Some(hub) => unreported(&hub, terminal)
            .is_some_and(|d| answered.is_none_or(|answered| !answered.names(&d))),
        None => window_says(app, json!({ "terminalId": terminal, "anew": true })),
    }
}

/// What `terminal` asks on its screen now, where screens are kept.
pub(crate) fn asked_on_screen(app: &AppHandle, terminal: &str) -> Option<Asked> {
    let hub = kept(app)?;
    unreported(&hub, terminal).map(|dialog| Asked::of(&dialog))
}

pub(super) fn kept(app: &AppHandle) -> Option<State<'_, RemoteHub>> {
    app.try_state::<RemoteHub>()
        .filter(|hub| super::keeps_output(app, hub))
}

fn window_says(app: &AppHandle, asked: Value) -> bool {
    crate::tab_requests::window_open(app)
        && crate::tab_requests::ask_within(app, "screen-asks-request", asked, WINDOW_WAIT)
            == Some(json!(true))
}

/// Whether `asks_on_screen` has a screen to read.
pub(crate) fn sees_screens(app: &AppHandle) -> bool {
    super::records_output(app) || crate::tab_requests::window_open(app)
}

/// How `terminal`'s screen ends, for a wait it shows no choice for.
fn tail_on_screen(hub: &RemoteHub, terminal: &str) -> Vec<String> {
    hub.on_screen(terminal, |grid| {
        crate::agent_screen_tail::screen_tail(&grid.drawn_rows())
    })
    .unwrap_or_default()
}

/// An agent soon draws a cut-off dialog again in a terminal that grew for it.
const REDRAW_WAIT: Duration = Duration::from_millis(600);

/// Makes room for the top of what `terminal` asks, where its screen is too short
/// for it, and waits for the agent to draw it whole: an answer names the dialog it
/// was given to, and the whole one is another.
fn unfold(hub: &RemoteHub, app: &AppHandle, terminal: &str) {
    let folded = || {
        hub.on_screen(terminal, |grid| {
            agent_dialog::folded_rows(&grid.drawn_rows())
        })
        .unwrap_or(0)
    };
    let cut = folded();
    if cut == 0 || !super::chat_size::unfold(app, terminal, cut) {
        return;
    }
    let until = Instant::now() + REDRAW_WAIT;
    while folded() > 0 && Instant::now() < until {
        std::thread::sleep(Duration::from_millis(40));
    }
}

fn dialog_json(dialog: &AgentDialog) -> Value {
    let mut out = json!(dialog);
    out["id"] = json!(agent_dialog::fingerprint(dialog));
    out
}

/// `agentDialog`: the report waiting on a terminal and the dialog it shows, or
/// `dialog: null` when it waits on nothing the screen shows as a choice, with
/// how the screen ends in `screen`. With `start` and nothing waiting, the
/// dialog the screen shows all the same: what the agent asks before it starts.
/// With `aside`, also what its sandbox asks.
pub(super) fn reply(hub: &RemoteHub, app: &AppHandle, v: &Value) -> Value {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let (project, terminal) = (field("project"), field("terminalId"));
    let mut out =
        json!({ "t": "agentDialog", "project": project, "terminalId": terminal, "dialog": null });
    // A phone that doesn't ask for `aside` would hold its messages back for one.
    let takes_aside = v.get("aside").and_then(Value::as_bool) == Some(true);
    let aside = || sandbox_ask(hub, terminal).filter(|_| takes_aside);
    if let Some(entry) = waiting(app, project, terminal) {
        out["key"] = json!(entry.key);
        out["ts"] = json!(entry.timestamp);
        unfold(hub, app, terminal);
        let mut shown = on_screen(hub, terminal);
        let hidden = shown.is_none() && sandbox_ask(hub, terminal).is_none();
        if hidden && uncover::press(hub, app, terminal, &entry.key) {
            unfold(hub, app, terminal);
            shown = on_screen(hub, terminal);
        }
        if let Some(dialog) = shown.or_else(aside) {
            out["dialog"] = dialog_json(&dialog);
            // A phone that predates MCP forms reads none of it: it shows the screen.
            if dialog.mcp_form.is_some() {
                out["screen"] = json!(tail_on_screen(hub, terminal));
            }
        } else {
            let tail = tail_on_screen(hub, terminal);
            if !tail.is_empty() {
                out["screen"] = json!(tail);
            }
        }
    } else if v.get("start").and_then(Value::as_bool) == Some(true) {
        let dialog = unreported(hub, terminal).filter(|d| d.mcp_form.is_none());
        if let Some(dialog) = dialog.or_else(aside) {
            out["dialog"] = dialog_json(&dialog);
        }
    }
    if let Some(req_id) = v.get("reqId") {
        out["reqId"] = req_id.clone();
    }
    out
}

/// The keys that pick `option` while `terminal` still shows the dialog a phone
/// was shown (`shown`, its id) with `option` among its choices.
pub(super) fn still_shown(
    hub: &RemoteHub,
    terminal: &str,
    shown: &str,
    option: &str,
) -> Result<String, String> {
    let dialog = on_screen(hub, terminal)
        .or_else(|| sandbox_ask(hub, terminal))
        .ok_or("The question isn't on the screen any more. Open the tab to answer it.")?;
    check(&dialog, shown, option)
}

/// Whether picking `option` on `terminal` now drops the answers already given.
pub(super) fn drops_answers(hub: &RemoteHub, terminal: &str, option: &str) -> bool {
    on_screen(hub, terminal).is_some_and(|dialog| agent_dialog::drops_answers(&dialog, option))
}

/// The writes that do `action` on the form `terminal` shows, while it still
/// shows the dialog a phone was shown (`shown`, its id).
pub(super) fn form_still_shown(
    hub: &RemoteHub,
    terminal: &str,
    shown: &str,
    action: &FormAction,
) -> Result<Vec<String>, String> {
    let dialog = on_screen(hub, terminal)
        .ok_or("The question isn't on the screen any more. Open the tab to answer it.")?;
    check_form(&dialog, shown, action)
}

fn check_form(
    dialog: &AgentDialog,
    shown: &str,
    action: &FormAction,
) -> Result<Vec<String>, String> {
    if !agent_dialog::still_answers(dialog, shown, None) {
        return Err("The question changed. Check it again before answering.".into());
    }
    let note = matches!(action, FormAction::Note { .. });
    if note && dialog.note.is_none() {
        return Err("This question takes no note.".into());
    }
    let mut writes = agent_dialog::form_writes(dialog.tabs.as_deref(), action)
        .ok_or_else(|| "That question isn't one the form has.".to_string())?;
    if let Some(off) = agent_dialog::off_chat_row(dialog).filter(|_| note) {
        writes.insert(0, off.into());
    }
    let moving = matches!(action, FormAction::Tab { .. } | FormAction::Step { .. });
    if let Some(off) = agent_dialog::off_own_answer(dialog).filter(|_| moving && !writes.is_empty())
    {
        writes.insert(0, off);
    }
    Ok(writes)
}

/// The writes that do `action` on the MCP form `terminal` shows, while it still
/// shows the form a phone was shown (`shown`, its id).
pub(super) fn mcp_form_still_shown(
    hub: &RemoteHub,
    terminal: &str,
    shown: &str,
    action: &McpFormAction,
) -> Result<Vec<String>, String> {
    let dialog = on_screen(hub, terminal)
        .ok_or("The question isn't on the screen any more. Open the tab to answer it.")?;
    let writes = check_mcp_form(&dialog, shown, action)?;
    if let (McpFormAction::Text { text }, Some(form)) = (action, &dialog.mcp_form) {
        super::mcp_text::keep(terminal, form, text);
    }
    Ok(writes)
}

fn check_mcp_form(
    dialog: &AgentDialog,
    shown: &str,
    action: &McpFormAction,
) -> Result<Vec<String>, String> {
    let form = dialog
        .mcp_form
        .as_ref()
        .filter(|_| agent_dialog::fingerprint(dialog) == shown)
        .ok_or("The question changed. Check it again before answering.")?;
    agent_dialog::mcp_form_writes(form, action)
        .ok_or_else(|| "The form changed on screen. Look again.".to_string())
}

/// The writes that answer with `text` in the text box `option` names, while
/// `terminal` still shows the dialog a phone was shown (`shown`, its id), with that
/// dialog as it is now; `approve` sends it with a yes, where the box takes one.
pub(super) fn input_still_shown(
    hub: &RemoteHub,
    terminal: &str,
    shown: &str,
    option: &str,
    text: &str,
    approve: bool,
) -> Result<(AgentDialog, Vec<String>), String> {
    let dialog = on_screen(hub, terminal)
        .ok_or("The question isn't on the screen any more. Open the tab to answer it.")?;
    let writes = check_input(&dialog, shown, option, text, approve)?;
    Ok((dialog, writes))
}

fn check_input(
    dialog: &AgentDialog,
    shown: &str,
    option: &str,
    text: &str,
    approve: bool,
) -> Result<Vec<String>, String> {
    if !agent_dialog::still_answers(dialog, shown, Some(option)) {
        return Err("The question changed. Check it again before answering.".into());
    }
    let found = dialog
        .options
        .iter()
        .find(|o| o.key == option && (o.input || o.amends))
        .ok_or("That choice takes no text.")?;
    if approve && !found.approves {
        return Err("That answer can't approve anything.".into());
    }
    let writes = agent_dialog::input_writes(dialog, found, text, approve);
    if writes.is_empty() || (text.trim().is_empty() && found.checked.is_none()) {
        return Err("Write an answer first.".into());
    }
    Ok(writes)
}

/// A Waiting report can land before the agent has drawn its dialog.
pub(super) const ALERT_READ: Duration = Duration::from_millis(1500);

/// What a Waiting alert says about its dialog (PROTOCOL.md, `dialog`): for a
/// permission prompt, what Allow approves and where `agent` can be told what to
/// do instead (`alert_json`); for a question form, the choices its buttons pick
/// (`choices_json`). None when the screen shows nothing the alert can answer
/// `within` that long, and then a tap can only open the tab.
pub(super) fn for_alert(
    hub: &RemoteHub,
    app: &AppHandle,
    terminal: &str,
    choices: bool,
    agent: Option<&str>,
    within: Duration,
) -> Option<Value> {
    let deadline = Instant::now() + within;
    loop {
        unfold(hub, app, terminal);
        if let Some(dialog) = on_screen(hub, terminal) {
            return if choices {
                choices_json(&dialog)
            } else {
                alert_json(&dialog, agent)
            };
        }
        if Instant::now() >= deadline {
            return None;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
}

fn alert_json(dialog: &AgentDialog, agent: Option<&str>) -> Option<Value> {
    let allow = dialog
        .options
        .iter()
        .find(|o| o.selected && !o.typed && !agent_dialog::refuses(o))?;
    let mut out = json!({
        "id": agent_dialog::fingerprint(dialog),
        "question": clip(&dialog.question, 300),
        "details": alert_details::of(dialog),
        "allow": clip(&allow.label, 120),
        "allowKey": allow.key,
    });
    let always = dialog
        .options
        .iter()
        .find(|o| o.key != allow.key && agent_dialog::always_allows(o));
    if let Some(always) = always {
        out["always"] = json!({
            "key": always.key,
            "label": clip(&agent_dialog::always_label(always), 120),
        });
    }
    let instead = dialog
        .options
        .iter()
        .find(|o| o.amends && agent_dialog::refuses(o));
    if let (Some(no), Some(agent)) = (instead, agent) {
        out["inputKey"] = json!(no.key);
        out["input"] = json!(format!("Tell {agent}"));
    }
    Some(out)
}

/// Most choices an alert offers as buttons; a longer list needs the app.
const MAX_ALERT_CHOICES: usize = 6;

/// A question's choices, for an alert's buttons: the question, the lines about
/// it, each plain choice, and the text box an answer can be written in (not
/// "Chat about this", which ends the question). None for what one press can't
/// answer: a form of several questions, a pick-many question, or no plain choice.
fn choices_json(dialog: &AgentDialog) -> Option<Value> {
    if dialog.tabs.is_some() || dialog.options.iter().any(|o| o.checked.is_some()) {
        return None;
    }
    let choices: Vec<Value> = dialog
        .options
        .iter()
        .filter(|o| !o.typed)
        .map(|o| {
            let mut choice = json!({ "key": o.key, "label": clip(&o.label, 80) });
            if !o.description.is_empty() {
                choice["description"] = json!(clip(&o.description, 100));
            }
            choice
        })
        .collect();
    if choices.is_empty() || choices.len() > MAX_ALERT_CHOICES {
        return None;
    }
    let mut out = json!({
        "id": agent_dialog::fingerprint(dialog),
        "question": clip(&dialog.question, 300),
        "details": alert_details::of(dialog),
        "choices": choices,
    });
    if let Some(input) = dialog.options.iter().find(|o| o.input) {
        out["inputKey"] = json!(input.key);
        out["input"] = json!(clip(&input.label, 80));
    }
    Some(out)
}

/// Whether Enter on `terminal` still picks the choice an alert named: the
/// dialog it showed (`shown`) with `option` highlighted.
pub(super) fn allow_still_shown(
    hub: &RemoteHub,
    terminal: &str,
    shown: &str,
    option: &str,
) -> Result<(), String> {
    let dialog = on_screen(hub, terminal)
        .ok_or("The question isn't on the screen any more. Open the tab to answer it.")?;
    check_allow(&dialog, shown, option)
}

fn check_allow(dialog: &AgentDialog, shown: &str, option: &str) -> Result<(), String> {
    if agent_dialog::fingerprint(dialog) != shown {
        return Err("The question changed. Open the tab to answer it.".into());
    }
    if !dialog.options.iter().any(|o| o.selected && o.key == option) {
        return Err("Another choice is highlighted now. Open the tab to answer it.".into());
    }
    Ok(())
}

/// The keys that pick the "don't ask again" yes an alert named (`option`), only
/// while `terminal` still shows the dialog it showed (`shown`).
pub(super) fn always_still_shown(
    hub: &RemoteHub,
    terminal: &str,
    shown: &str,
    option: &str,
) -> Result<String, String> {
    let dialog = on_screen(hub, terminal)
        .ok_or("The question isn't on the screen any more. Open the tab to answer it.")?;
    check_always(&dialog, shown, option)
}

fn check_always(dialog: &AgentDialog, shown: &str, option: &str) -> Result<String, String> {
    let keys = check(dialog, shown, option)?;
    let always = dialog
        .options
        .iter()
        .any(|o| o.key == option && agent_dialog::always_allows(o));
    always
        .then_some(keys)
        .ok_or_else(|| "That choice isn't one the question offers.".into())
}

fn check(dialog: &AgentDialog, shown: &str, option: &str) -> Result<String, String> {
    if !agent_dialog::still_answers(dialog, shown, Some(option)) {
        return Err("The question changed. Check it again before answering.".into());
    }
    dialog
        .options
        .iter()
        .chain(&dialog.submit)
        .find(|o| o.key == option)
        .map(|o| agent_dialog::answer_keys(dialog, o))
        .ok_or_else(|| "That choice isn't one the question offers.".into())
}

#[cfg(test)]
#[path = "dialog_tests.rs"]
mod tests;
