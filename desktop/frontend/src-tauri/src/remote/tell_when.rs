//! "Tell Me When It Finishes" (tell_when.rs) on the phone: what runs in the
//! terminal it has open (`terminalRun`), what it waits on (`tellWhens`), and the
//! news when that is over, to the phone that asked and no other. A phone showing
//! the app gets it as a frame; any other as a notification, whatever its alert
//! settings, since someone there asked for this one. One that can't be reached
//! either way hears it when it's back.
use super::{
    deliver_push, make_push_device, on_screen_devices, open_tab::send_to_device, push_collapse_id,
    relay_body, relay_client, scoped_devices, seal_push, Delivery, RemoteHub,
};
use crate::remotestore::load_config;
use crate::rt::AppHandle;
use crate::tell_when::{self, Closing, News, Wait};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::sync::mpsc::{self, SyncSender};
use std::time::{Duration, Instant};
use tauri::Manager;

/// The phone may send `tellWhen`, `tellWhenCancel` and `tellWhenList`, and hears
/// `terminalRun`. Left out for a phone another computer relays here: its
/// notifications come from computers it is paired with.
pub(super) const FEATURE: &str = "tellWhen";

/// How long lpm, closing, waits for its last news to be sent.
const CLOSING_WAIT: Duration = Duration::from_secs(2);
/// How long after a start news for phones waits for the phone server.
const SERVER_WAIT: Duration = Duration::from_secs(60);

fn hub(app: &AppHandle) -> Option<RemoteHub> {
    app.try_state::<RemoteHub>().map(|hub| hub.inner().clone())
}

pub(super) fn handle(
    hub: &RemoteHub,
    app: &AppHandle,
    out: &SyncSender<String>,
    device: &str,
    t: &str,
    v: &Value,
) {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let (terminal, run_id) = (field("terminal"), field("runId"));
    match t {
        "tellWhen" => {
            let asked = if run_id.is_empty() {
                tell_when::ask_command(app, device, field("project"), terminal, field("run"))
            } else {
                tell_when::ask_action(device, run_id, field("label"))
            };
            let _ = out.try_send(answer(terminal, run_id, asked).to_string());
        }
        "tellWhenCancel" => {
            tell_when::cancel(device, terminal, run_id);
            let _ = out.try_send(json!({ "t": t, "ok": true }).to_string());
        }
        _ => {
            for wait in tell_when::take_missed(device) {
                if let Some(news) = &wait.news {
                    let _ = out.try_send(news_frame(&wait, news).to_string());
                }
            }
        }
    }
    send_to_device(hub, device, &list_frame(device));
}

fn answer(terminal: &str, run_id: &str, asked: Result<Option<News>, String>) -> Value {
    let mut reply = json!({ "t": "tellWhen", "ok": asked.is_ok() });
    name_target(&mut reply, terminal, run_id);
    match asked {
        Ok(Some(news)) => {
            reply["over"] = json!(true);
            reply["body"] = json!(news.body);
        }
        Ok(None) => {}
        Err(error) => reply["error"] = json!(error),
    }
    reply
}

fn name_target(frame: &mut Value, terminal: &str, run_id: &str) {
    if run_id.is_empty() {
        frame["terminal"] = json!(terminal);
    } else {
        frame["runId"] = json!(run_id);
    }
}

fn list_frame(device: &str) -> Value {
    let waits: Vec<Value> = tell_when::list(device)
        .iter()
        .map(|wait| {
            let mut row = json!({ "project": wait.project, "name": wait.name });
            name_target(&mut row, &wait.terminal, &wait.run_id);
            row
        })
        .collect();
    json!({ "t": "tellWhens", "waits": waits })
}

fn news_frame(wait: &Wait, news: &News) -> Value {
    let mut frame = json!({
        "t": "tellWhenDone",
        "project": wait.project,
        "title": news.title,
        "body": news.body,
        "ts": news.ts,
        "tab": news.tab,
    });
    name_target(&mut frame, &wait.terminal, &wait.run_id);
    frame
}

/// A tap opens the tab, or the project when the tab is gone or it was an action.
fn push_payload(server_id: &str, wait: &Wait, news: &News) -> String {
    let mut payload = json!({
        "serverId": server_id,
        "target": "tellWhen",
        "project": wait.project,
        "projectLabel": news.title,
        "title": news.title,
        "body": news.body,
        "ts": news.ts,
        "key": wait.key(),
    });
    if news.tab {
        payload["terminalId"] = json!(wait.terminal);
    }
    payload.to_string()
}

fn run_frame(id: &str) -> Value {
    let run = crate::termrun::running(id).map(|run| {
        let mut o = json!({ "run": run.run, "name": run.name });
        if let Some(since) = run.since {
            o["startedAt"] = json!(since);
        }
        o
    });
    json!({ "t": "terminalRun", "id": id, "run": run })
}

/// A phone opened the terminal: say what runs in it.
pub(super) fn opened(app: &AppHandle, out: &SyncSender<String>, id: &str) {
    let _ = out.try_send(run_frame(id).to_string());
    crate::termrun::opened(app, id);
}

/// Something started or ended in a terminal, for the phones showing it.
pub(crate) fn run_changed(app: &AppHandle, id: &str) {
    let Some(hub) = hub(app) else {
        return;
    };
    let clients = hub.inner.clients.lock().unwrap();
    let showing: Vec<_> = clients
        .values()
        .filter(|c| c.subs.lock().unwrap().contains(id))
        .map(|c| c.tx.clone())
        .collect();
    drop(clients);
    if showing.is_empty() {
        return;
    }
    let frame = run_frame(id).to_string();
    for tx in showing {
        let _ = tx.try_send(frame.clone());
    }
}

/// Whether a phone has the terminal open.
pub(crate) fn shown(app: &AppHandle, id: &str) -> bool {
    app.try_state::<RemoteHub>().is_some_and(|hub| {
        let clients = hub.inner.clients.lock().unwrap();
        let shown = clients
            .values()
            .any(|c| c.subs.lock().unwrap().contains(id));
        shown
    })
}

/// Whether the desktop knows the tab as an agent's.
pub(crate) fn is_agent_tab(app: &AppHandle, id: &str) -> bool {
    app.try_state::<RemoteHub>().is_some_and(|hub| {
        let clis = hub.inner.clis.lock().unwrap();
        clis.get(id).is_some_and(|cli| !cli.is_empty())
    })
}

pub(crate) fn list_changed(app: &AppHandle, device: &str) {
    if let Some(hub) = hub(app) {
        send_to_device(&hub, device, &list_frame(device));
    }
}

/// The phone closes tabs itself, unless it asked for that once they're done.
pub(super) fn closes_tabs(device: &str, t: &str, v: &Value) {
    if v.get("whenDone").and_then(Value::as_bool) == Some(true) {
        return;
    }
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default().into();
    match t {
        "closeTerminal" => tell_when::closes(device, Closing::Tab(field("id"))),
        "closeOtherTerminals" => tell_when::closes(device, Closing::Project(field("project"))),
        _ => {}
    }
}

/// The phone stopped the action itself: it doesn't need telling.
pub(super) fn stops_action(hub: &RemoteHub, device: &str, run_id: &str) {
    if tell_when::cancel(device, "", run_id) {
        send_to_device(hub, device, &list_frame(device));
    }
}

/// Tell the phone the news in `wait`, or keep it for when the phone is back if
/// nothing reaches it now.
pub(crate) fn tell(app: &AppHandle, wait: Wait) {
    let Some(hub) = hub(app) else {
        return tell_when::keep(wait);
    };
    send_to_device(&hub, &wait.device, &list_frame(&wait.device));
    if tell_on_screen(&hub, &wait) {
        return;
    }
    let Some(push) = prepare(&hub, &wait) else {
        return tell_when::keep(wait);
    };
    std::thread::spawn(move || {
        // The phone may have opened the app while the push was failing.
        if !push() && !tell_on_screen(&hub, &wait) {
            tell_when::keep(wait);
        }
    });
}

fn tell_on_screen(hub: &RemoteHub, wait: &Wait) -> bool {
    wait.news.as_ref().is_some_and(|news| {
        on_screen_devices(hub).contains(&wait.device)
            && send_to_device(hub, &wait.device, &news_frame(wait, news))
    })
}

/// The notification, ready to send, saying whether it went out; None for a phone
/// that has nowhere to send it.
fn prepare(hub: &RemoteHub, wait: &Wait) -> Option<impl FnOnce() -> bool + Send + 'static> {
    let running =
        hub.inner.enabled.load(Ordering::Relaxed) && hub.inner.running.load(Ordering::Relaxed);
    if !running {
        return None;
    }
    let cfg = load_config();
    let device = scoped_devices(&cfg)
        .into_iter()
        .find(|d| d.id == wait.device && !d.apns_token.is_empty())?;
    let device = make_push_device(&device)?;
    let server_id = cfg.flavor_server_id();
    let plaintext = push_payload(&server_id, wait, wait.news.as_ref()?);
    let collapse_id = push_collapse_id(&server_id, &wait.project, &wait.key());
    let blob = seal_push(&device.key, plaintext.as_bytes())?;
    let body = relay_body(&device, blob, Some(&collapse_id), false);
    let (hub, relay) = (hub.clone(), cfg.effective_relay());
    Some(move || {
        relay_client().is_some_and(|client| {
            let delivery = deliver_push(client, &relay, &hub, &device.id, body);
            matches!(delivery, Delivery::Sent)
        })
    })
}

/// The same for a closing lpm: waits for the news to go out, and gives back
/// what didn't reach its phone.
pub(crate) fn tell_now(app: &AppHandle, waits: Vec<Wait>) -> Vec<Wait> {
    let Some(hub) = hub(app) else {
        return waits;
    };
    let (done, sent) = mpsc::channel::<String>();
    let mut left = Vec::new();
    for wait in waits {
        if tell_on_screen(&hub, &wait) {
            continue;
        }
        if let Some(push) = prepare(&hub, &wait) {
            let (done, told) = (done.clone(), told_key(&wait));
            std::thread::spawn(move || {
                if push() {
                    let _ = done.send(told);
                }
            });
        }
        left.push(wait);
    }
    drop(done);
    let closes = Instant::now() + CLOSING_WAIT;
    while let Ok(told) = sent.recv_timeout(closes.saturating_duration_since(Instant::now())) {
        left.retain(|wait| told_key(wait) != told);
    }
    left
}

fn told_key(wait: &Wait) -> String {
    format!("{} {}", wait.device, wait.key())
}

/// After a start: tell what's left to tell, once the phone server is up.
pub(crate) fn tell_missed_soon(app: &AppHandle) {
    if !tell_when::has_missed() {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let Some(hub) = hub(&app) else {
            return;
        };
        let mut waited = Duration::ZERO;
        while !hub.inner.running.load(Ordering::Relaxed) && waited < SERVER_WAIT {
            std::thread::sleep(Duration::from_secs(1));
            waited += Duration::from_secs(1);
        }
        tell_when::tell_missed(&app);
    });
}

#[cfg(test)]
#[path = "tell_when_tests.rs"]
mod tests;
