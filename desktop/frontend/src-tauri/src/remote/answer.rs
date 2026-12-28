//! Answering an agent from a phone notification: allowing or denying the
//! permission prompt it waits on, or replying to the turn it finished. The
//! notification names the status report it was sent for, and the Mac types into
//! the terminal only while that report still stands — a late tap must never land
//! in whatever the agent shows by then.
use super::agent_screen::gone;
use super::shells_turn::{type_for_agent, EXITED};
use super::typed_answer::{write_apart, AskedIn, WRITE_GAP};
use super::RemoteHub;
use crate::agent_box::BoxAgent;
use crate::agentkind::AgentKind;
use crate::rt::AppHandle;
use crate::status::{
    is_live, now_millis, StatusEntry, StatusStore, STATUS_DONE, STATUS_ERROR, STATUS_WAITING,
};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::Manager;

/// The phone may send `answerAgent`.
pub(super) const FEATURE: &str = "answerAgent";

const ALLOW: &str = "allow";
const DENY: &str = "deny";
/// The yes that stops the same question coming back, as the alert's
/// `dialog.always` named it.
const ALWAYS: &str = "always";
const REPLY: &str = "reply";
/// One of the dialog's options, read for the phone by `agentDialog`.
const PICK: &str = "pick";
/// A form's tabs, highlight, note or cancel (`FormAction`).
const FORM: &str = "form";
/// An answer written in one of the dialog's text boxes.
pub(super) const INPUT: &str = "input";
/// A field of an MCP server's form filled in, or the form sent (`McpFormAction`).
const MCP_FORM: &str = "mcpForm";

/// An MCP form works out what a key does from what it drew for the key before.
const MCP_FORM_WRITE_GAP: Duration = Duration::from_millis(200);

/// Anything longer belongs in the app's composer.
const MAX_REPLY_CHARS: usize = 4000;

/// Enter landing while an agent redraws a pasted line is swallowed
/// (components/terminal/submitGate.ts), so it waits for the screen to go quiet,
/// and goes again once if nothing at all redrew after it.
const QUIET: Duration = Duration::from_millis(150);
const QUIET_CEILING: Duration = Duration::from_millis(1500);
const ENTER_VERIFY: Duration = Duration::from_millis(500);

#[derive(Default)]
pub(super) struct Request {
    project: String,
    terminal: String,
    key: String,
    ts: i64,
    pub(super) action: String,
    pub(super) text: String,
    /// For a pick: the option's key, and the id of the dialog it was picked from.
    option: String,
    dialog: String,
    pub(super) form: Option<crate::agent_dialog::FormAction>,
    pub(super) mcp_form: Option<crate::agent_dialog::McpFormAction>,
    /// For an input: send the text with a yes (a plan approved with feedback).
    approve: bool,
    /// For a pick: the question the agent asks before it starts, which no report
    /// stands for (`dialog::START_FEATURE`).
    start: bool,
}

/// The answers a notification about `entry` may offer. Allow and Deny are Enter
/// and Esc on the dialog, which is what Claude Code's and Codex's permission
/// prompts take, and a written answer goes in the no that takes words, to say
/// what to do instead; a question form (a question, a plan to approve) offers its
/// choices and its text box; an MCP dialog and other agents' prompts need the
/// app. Any agent that finished its turn takes a reply. An answer to a dialog
/// stays only on an alert whose dialog the Mac could read off the screen
/// (`with_dialog`), so the phone always shows what it answers.
pub(super) fn actions(entry: &StatusEntry) -> Vec<&'static str> {
    match entry.value.as_str() {
        STATUS_WAITING if permission_prompt(entry) => vec![ALLOW, DENY, INPUT],
        STATUS_WAITING if question_form(entry) => vec![PICK, INPUT],
        STATUS_DONE if AgentKind::of_key(&entry.key).is_some() => vec![REPLY],
        _ => Vec::new(),
    }
}

/// The answers left once the alert's dialog was read (`Some`) or couldn't be:
/// Allow needs the choice it picks, a pick the choices, and a written answer
/// the box it goes in (`dialog::for_alert`).
pub(super) fn with_dialog(actions: Vec<&'static str>, dialog: Option<&Value>) -> Vec<&'static str> {
    let has = |field: &str| dialog.and_then(|d| d.get(field)).is_some();
    actions
        .into_iter()
        .filter(|a| match *a {
            ALLOW | DENY => has("allowKey"),
            PICK => has("choices"),
            INPUT => has("inputKey"),
            _ => true,
        })
        .collect()
}

pub(super) fn offers_allow(actions: &[&'static str]) -> bool {
    actions.contains(&ALLOW)
}

/// Whether the alert's answers wait on the dialog read off the screen.
pub(super) fn reads_dialog(actions: &[&'static str]) -> bool {
    actions.iter().any(|a| *a == ALLOW || *a == PICK)
}

/// Whether the dialog to read is one of choices rather than a permission prompt.
pub(super) fn offers_choices(actions: &[&'static str]) -> bool {
    actions.contains(&PICK)
}

fn question_form(entry: &StatusEntry) -> bool {
    entry.form && !entry.held && AgentKind::of_key(&entry.key).is_some()
}

fn permission_prompt(entry: &StatusEntry) -> bool {
    !entry.form
        && !entry.held
        && matches!(
            AgentKind::of_key(&entry.key),
            Some(AgentKind::Claude | AgentKind::Codex)
        )
}

/// Answer off the read loop: a reply waits on the agent's screen before Enter.
pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let field = |k: &str| {
        v.get(k)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let request = Request {
        project: field("project"),
        terminal: field("terminalId"),
        key: field("key"),
        ts: v.get("ts").and_then(Value::as_i64).unwrap_or(0),
        action: field("action"),
        text: field("text"),
        option: field("option"),
        dialog: field("dialog"),
        form: v
            .get("form")
            .and_then(|f| serde_json::from_value(f.clone()).ok()),
        mcp_form: v
            .get("mcpForm")
            .and_then(|f| serde_json::from_value(f.clone()).ok()),
        approve: v.get("approve").and_then(Value::as_bool).unwrap_or(false),
        start: v.get("start").and_then(Value::as_bool).unwrap_or(false),
    };
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    std::thread::spawn(move || {
        let answered =
            super::one_answer::in_turn(&request.terminal, || answer(&hub, &app, &request));
        let mut reply = match answered {
            Ok(()) => json!({ "ok": true }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!("answerAgent");
        if !req_id.is_null() {
            reply["reqId"] = req_id;
        }
        let _ = out.try_send(reply.to_string());
    });
}

/// Picks `option` of the dialog `dialog` (its id) on `terminal`, the way a
/// phone's `pick` does: only while the report `key` from `ts` still waits there
/// and the screen still shows that dialog. With `text`, writes it in the option's
/// text box, as a phone's `input` does. Otherwise nothing is typed, and what
/// moved on comes back in words.
#[allow(clippy::too_many_arguments)]
pub(super) fn pick(
    hub: &RemoteHub,
    app: &AppHandle,
    project: &str,
    terminal: &str,
    (key, ts): (&str, i64),
    dialog: &str,
    option: &str,
    text: Option<&str>,
) -> Result<Option<String>, String> {
    let request = Request {
        project: project.to_string(),
        terminal: terminal.to_string(),
        key: key.to_string(),
        ts,
        action: if text.is_some() { INPUT } else { PICK }.to_string(),
        text: text.unwrap_or_default().to_string(),
        option: option.to_string(),
        dialog: dialog.to_string(),
        ..Default::default()
    };
    if_still_asked(hub, app, &request, || match text {
        Some(_) => type_answer(hub, app, &request),
        None => pick_listed(hub, app, &request),
    })
}

/// Goes to question `to` of the form `dialog`, the way a phone's `form` does,
/// under the same terms as `pick`.
pub(super) fn go_to_tab(
    hub: &RemoteHub,
    app: &AppHandle,
    project: &str,
    terminal: &str,
    (key, ts): (&str, i64),
    dialog: &str,
    to: usize,
) -> Result<Option<String>, String> {
    let action = crate::agent_dialog::FormAction::Tab { to };
    let request = Request {
        project: project.to_string(),
        terminal: terminal.to_string(),
        key: key.to_string(),
        ts,
        action: FORM.to_string(),
        dialog: dialog.to_string(),
        ..Default::default()
    };
    if_still_asked(hub, app, &request, || {
        let writes = super::dialog::form_still_shown(hub, terminal, dialog, &action)?;
        let press = |keys: &str| type_for_agent(app, terminal, keys);
        write_apart(press, &writes, WRITE_GAP)
    })
}

/// Runs `act` while the question `r` answers still waits, or says in words what
/// moved on.
fn if_still_asked(
    hub: &RemoteHub,
    app: &AppHandle,
    r: &Request,
    act: impl FnOnce() -> Result<(), String>,
) -> Result<Option<String>, String> {
    let entries = app.state::<Arc<StatusStore>>().list(&r.project);
    let press = |keys: &str| type_for_agent(app, &r.terminal, keys);
    match make_way(hub, &entries, r, press).and_then(|()| act()) {
        Err(e) if e == gone() => Err(e),
        answered => Ok(answered.err()),
    }
}

fn answer(hub: &RemoteHub, app: &AppHandle, r: &Request) -> Result<(), String> {
    if r.project.is_empty() || r.terminal.is_empty() {
        return Err("This notification doesn't name a terminal.".into());
    }
    let entries = app.state::<Arc<StatusStore>>().list(&r.project);
    let press = |keys: &str| type_for_agent(app, &r.terminal, keys);
    if r.action != REPLY {
        make_way(hub, &entries, r, press)?;
    }
    match r.action.as_str() {
        ALLOW | DENY => {
            // An alert that named the choice Allow approves (a Mac that read the
            // dialog) is answered only while Enter still picks that choice.
            if r.action == ALLOW && !r.dialog.is_empty() {
                super::dialog::allow_still_shown(hub, &r.terminal, &r.dialog, &r.option)?;
            }
            if r.action == DENY {
                super::alerted::may_deny(hub, &r.terminal, &r.dialog, r.ts)?;
            }
            let key = if r.action == ALLOW { "\r" } else { "\x1b" };
            press(key)
        }
        PICK => {
            let dropped = super::dialog::drops_answers(hub, &r.terminal, &r.option);
            pick_listed(hub, app, r)?;
            if dropped {
                super::own_answer::clear(hub, app, &r.terminal);
            }
            Ok(())
        }
        ALWAYS => {
            let keys = super::dialog::always_still_shown(hub, &r.terminal, &r.dialog, &r.option)?;
            press(&keys)
        }
        FORM => {
            let action = r.form.as_ref().ok_or("This answer isn't one lpm knows.")?;
            let writes = super::dialog::form_still_shown(hub, &r.terminal, &r.dialog, action)?;
            write_apart(press, &writes, WRITE_GAP)?;
            if matches!(action, crate::agent_dialog::FormAction::Cancel) {
                super::own_answer::clear(hub, app, &r.terminal);
            }
            Ok(())
        }
        MCP_FORM => {
            let action = r
                .mcp_form
                .as_ref()
                .ok_or("This answer isn't one lpm knows.")?;
            let writes = super::dialog::mcp_form_still_shown(hub, &r.terminal, &r.dialog, action)?;
            write_apart(press, &writes, MCP_FORM_WRITE_GAP)
        }
        INPUT => type_answer(hub, app, r),
        REPLY => {
            let text = reply_text(&r.text)?;
            ready_for_reply(&entries, &r.terminal)?;
            let session = crate::pty::session(&app.state::<crate::pty::PtyState>(), &r.terminal)
                .ok_or_else(gone)?;
            agent_still_there(session.shell_at_prompt_now(), &entries, r)?;
            type_reply(hub, app, &r.terminal, &text)?;
            remember(hub, app, r, text);
            Ok(())
        }
        _ => Err("This answer isn't one lpm knows.".into()),
    }
}

/// Runs `act` with the terminal the answer goes to.
fn asked_in<T>(
    hub: &RemoteHub,
    app: &AppHandle,
    terminal: &str,
    act: impl FnOnce(&AskedIn) -> T,
) -> T {
    let session = crate::pty::session(&app.state::<crate::pty::PtyState>(), terminal);
    act(&AskedIn {
        read: &|| super::dialog::on_screen(hub, terminal),
        rows: &|| super::agent_screen::on_screen(hub, terminal),
        press: &|keys| type_for_agent(app, terminal, keys),
        drew_at: &|| session.as_ref().map_or(0, |s| s.last_output()),
    })
}

fn pick_listed(hub: &RemoteHub, app: &AppHandle, r: &Request) -> Result<(), String> {
    asked_in(hub, app, &r.terminal, |at| {
        let dialog = at.empty_box(&r.dialog, &r.option)?;
        let keys = super::dialog::still_shown(hub, &r.terminal, &dialog, &r.option)?;
        (at.press)(&keys)
    })
}

fn type_answer(hub: &RemoteHub, app: &AppHandle, r: &Request) -> Result<(), String> {
    let (asked, writes) = super::dialog::input_still_shown(
        hub,
        &r.terminal,
        &r.dialog,
        &r.option,
        &r.text,
        r.approve,
    )?;
    asked_in(hub, app, &r.terminal, |at| {
        at.send(&asked, &r.option, &r.text, writes)
    })?;
    super::own_answer::note(&r.terminal, &r.text);
    Ok(())
}

/// Readies the terminal for an answer to what it still asks. Text in the message box
/// is put away for that one only: a late answer types nothing at all.
fn make_way(
    hub: &RemoteHub,
    entries: &[StatusEntry],
    r: &Request,
    press: impl Fn(&str) -> Result<(), String>,
) -> Result<(), String> {
    still_open(entries, r)?;
    super::answer_length::check(r)?;
    let told = (r.action == DENY && r.dialog.is_empty())
        .then(|| super::alerted::shown(&r.terminal, r.ts))
        .flatten();
    let dialog = told.as_deref().unwrap_or(&r.dialog);
    super::agent_screen::put_draft_away(hub, &r.terminal, dialog, press)
}

fn still_open(entries: &[StatusEntry], r: &Request) -> Result<(), String> {
    match r.action.as_str() {
        ALLOW | DENY | ALWAYS | MCP_FORM => prompt_still_open(entries, r),
        PICK | FORM | INPUT => still_asked(entries, r),
        _ => Err("This answer isn't one lpm knows.".into()),
    }
}

fn prompt_still_open(entries: &[StatusEntry], r: &Request) -> Result<(), String> {
    let open = entries.iter().any(|e| {
        e.key == r.key
            && e.pane_id == r.terminal
            && e.value == STATUS_WAITING
            && e.timestamp == r.ts
            && (answers_dialog(&r.action) || permission_prompt(e))
    });
    if open {
        Ok(())
    } else {
        Err("This prompt was already answered.".into())
    }
}

/// A question asked before the agent starts (`start`) is answered only while no
/// report waits on its terminal; any other only while its report still waits.
fn still_asked(entries: &[StatusEntry], r: &Request) -> Result<(), String> {
    if r.start {
        nothing_waits(entries, &r.terminal)
    } else {
        prompt_still_open(entries, r)
    }
}

/// A report that waits names what the screen asks now.
fn nothing_waits(entries: &[StatusEntry], terminal: &str) -> Result<(), String> {
    if entries
        .iter()
        .any(|e| e.pane_id == terminal && e.value == STATUS_WAITING)
    {
        return Err("The question changed. Check it again before answering.".into());
    }
    Ok(())
}

/// Answers checked against the dialog still on screen (`super::dialog`), so
/// they suit any agent's dialog, a question form's included.
fn answers_dialog(action: &str) -> bool {
    matches!(action, PICK | FORM | INPUT | MCP_FORM)
}

fn reply_text(text: &str) -> Result<String, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("Type a reply first.".into());
    }
    if text.chars().count() > MAX_REPLY_CHARS {
        return Err("That's too long for a reply here. Open the tab to send it.".into());
    }
    Ok(text.to_string())
}

/// A reply goes only to an agent sitting at its prompt: typed into a dialog it
/// would pick an option, and one that took up new work has moved on from what
/// the notification said.
fn ready_for_reply(entries: &[StatusEntry], terminal: &str) -> Result<(), String> {
    let on_pane = || entries.iter().filter(|e| e.pane_id == terminal);
    if on_pane().any(|e| e.value == STATUS_WAITING) {
        return Err("The agent is waiting on a prompt. Open the tab to answer it.".into());
    }
    if on_pane().any(|e| is_live(&e.value)) {
        return Err("The agent is working again. Open the tab to reply.".into());
    }
    Ok(())
}

/// Once the agent quits, its tab is a plain shell that would run the reply as a
/// command. Where the shell can't be watched (an SSH or WSL tab), the finish or
/// problem the phone was told of must still stand, as its notification does.
fn agent_still_there(
    shell_at_prompt: Option<bool>,
    entries: &[StatusEntry],
    r: &Request,
) -> Result<(), String> {
    let reported = || {
        entries.iter().any(|e| {
            e.key == r.key
                && e.pane_id == r.terminal
                && matches!(e.value.as_str(), STATUS_DONE | STATUS_ERROR)
                && e.timestamp == r.ts
        })
    };
    match shell_at_prompt {
        Some(true) => Err(EXITED.into()),
        Some(false) => Ok(()),
        None if reported() => Ok(()),
        None => Err("This notification is out of date. Open the tab to reply.".into()),
    }
}

const ASKING: &str = "The agent is asking something. Open the tab to answer.";

/// Types `text` into the agent in `terminal` and submits it, the way a reply
/// from a notification goes (ci_fix_loop.rs sends the next failing check so).
pub(crate) fn type_prompt(app: &AppHandle, terminal: &str, text: &str) -> Result<(), String> {
    let hub = app.try_state::<RemoteHub>().ok_or_else(gone)?;
    type_reply(hub.inner(), app, terminal, text)
}

fn type_reply(hub: &RemoteHub, app: &AppHandle, terminal: &str, text: &str) -> Result<(), String> {
    let write = |data: &str| type_for_agent(app, terminal, data);
    if !hub.bracketed_paste(terminal) {
        let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
        return write(&format!("{line}\r"));
    }
    let body = text
        .replace('\x1b', "␛")
        .replace("\r\n", "\r")
        .replace('\n', "\r");
    let provider = hub.agent_session(terminal).map(|s| s.provider);
    let shut = if takes_enter(provider.as_deref(), &body) {
        " "
    } else {
        ""
    };
    let boxed = provider.as_deref().and_then(BoxAgent::of);
    if let Some(agent) = boxed {
        super::agent_screen::clear_box(hub, terminal, agent, write)?;
        // The view just left may have covered a question.
        if super::dialog::asks_on_screen(app, terminal) {
            return Err(ASKING.into());
        }
        if super::agent_screen::behind_panel(hub, terminal, agent) {
            let agent = agent.name();
            return Err(format!(
                "{agent} has something open in the terminal. Open the tab to reply."
            ));
        }
    }
    write(&format!("\x1b[200~{body}{shut}\x1b[201~"))?;
    let session = crate::pty::session(&app.state::<crate::pty::PtyState>(), terminal);
    if let Some(s) = &session {
        wait_quiet(|| s.last_output());
    }
    if boxed.is_some() && super::dialog::asks_on_screen(app, terminal) {
        return Err(ASKING.into());
    }
    let enter_at = now_millis();
    if let Err(e) = write("\r") {
        if e == EXITED {
            super::shells_turn::drop_line(app, terminal);
        }
        return Err(e);
    }
    if let Some(s) = &session {
        std::thread::sleep(ENTER_VERIFY);
        if s.last_output() < enter_at && !super::dialog::asks_on_screen(app, terminal) {
            write("\r")?;
        }
    }
    Ok(())
}

/// Whether what `body` ends in would take the Enter meant to send it, which a
/// space after it avoids: OpenCode lists files for an "@" word, and Claude makes
/// a line break of a "\".
fn takes_enter(provider: Option<&str>, body: &str) -> bool {
    match provider {
        Some("opencode") => ends_in_mention(body),
        Some("claude") => body.ends_with('\\'),
        _ => false,
    }
}

fn ends_in_mention(body: &str) -> bool {
    body.rsplit(char::is_whitespace)
        .next()
        .is_some_and(|word| word.starts_with('@'))
}

fn wait_quiet(last_output: impl Fn() -> i64) {
    let start = Instant::now();
    std::thread::sleep(QUIET);
    while start.elapsed() < QUIET_CEILING {
        if now_millis() - last_output() >= QUIET.as_millis() as i64 {
            return;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// A reply joins the shared prompt history, as one sent from the composer does.
fn remember(hub: &RemoteHub, app: &AppHandle, r: &Request, text: String) {
    let label = hub
        .inner
        .labels
        .lock()
        .unwrap()
        .get(&r.terminal)
        .cloned()
        .unwrap_or_default();
    let input = crate::message_history::AddInput {
        text,
        project_name: r.project.clone(),
        terminal_id: r.terminal.clone(),
        terminal_label: label,
        images: Default::default(),
        original_project: String::new(),
        draft_id: None,
    };
    let _ = crate::message_history::message_history_add(
        app.clone(),
        app.state::<crate::message_history::MessageHistoryState>(),
        input,
    );
}

#[cfg(test)]
#[path = "answer_tests.rs"]
mod tests;
