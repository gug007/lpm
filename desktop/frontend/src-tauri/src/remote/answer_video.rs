//! Videos of answers on the phone: `answerVideo` starts one,
//! `answerVideoRemake` makes one again at another quality and
//! `answerVideoRemove` stops or takes one away, each answering with the
//! conversation's `videos` as its frames carry them. When one is ready, the
//! phone that asked for it hears, and every phone that hears about finished
//! agents.
use super::{mac_alert, RemoteHub};
use crate::ignoredhost::str_arg;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use tauri::Manager;

pub(super) fn handle(
    hub: &RemoteHub,
    app: &AppHandle,
    out: &SyncSender<String>,
    device: &str,
    t: &str,
    v: &Value,
) {
    let id = str_arg(v, "id").to_string();
    let session = hub.agent_session(&id);
    let (app, out, device) = (app.clone(), out.clone(), device.to_string());
    let (t, v) = (t.to_string(), v.clone());
    std::thread::spawn(move || {
        let mut reply = match answer(&app, session, &device, &t, &v) {
            Ok(videos) => json!({ "ok": true, "videos": videos }),
            Err(e) => json!({ "ok": false, "error": e }),
        };
        reply["t"] = json!(t);
        reply["id"] = json!(id);
        if let Some(req_id) = v.get("reqId") {
            reply["reqId"] = req_id.clone();
        }
        let _ = out.try_send(reply.to_string());
    });
}

fn answer(
    app: &AppHandle,
    session: Option<AgentSession>,
    device: &str,
    t: &str,
    v: &Value,
) -> Result<Value, String> {
    let session = session.ok_or("There's no conversation to make a video of.")?;
    let videos = match t {
        "answerVideo" => crate::answervideo::start(
            app,
            str_arg(v, "project"),
            &session,
            str_arg(v, "item"),
            str_arg(v, "depth"),
            v.get("quality").and_then(Value::as_str),
            Some(device.to_string()),
        )?,
        "answerVideoRemake" => crate::answervideo::remake(
            app,
            str_arg(v, "project"),
            &session,
            str_arg(v, "video"),
            str_arg(v, "quality"),
            Some(device.to_string()),
        )?,
        _ => crate::answervideo::remove(&session, str_arg(v, "video")),
    };
    Ok(json!(videos))
}

pub(crate) struct News<'a> {
    pub(crate) id: &'a str,
    pub(crate) project: &'a str,
    /// The phone that asked for the video.
    pub(crate) device: Option<&'a str>,
    /// The tab the chat is open in.
    pub(crate) terminal: Option<&'a str>,
    pub(crate) ready: bool,
    pub(crate) title: &'a str,
    pub(crate) body: &'a str,
}

/// A tap opens the chat's tab, or the project once the tab is closed.
fn payload(server_id: &str, news: &News, ts: i64) -> String {
    let mut payload = json!({
        "serverId": server_id,
        "target": "tellWhen",
        "project": news.project,
        "projectLabel": news.title,
        "title": news.title,
        "body": news.body,
        "ts": ts,
        "key": format!("answerVideo:{}", news.id),
    });
    if let Some(terminal) = news.terminal {
        payload["terminalId"] = json!(terminal);
    }
    payload.to_string()
}

/// The tab `session` is open in, if any.
pub(crate) fn terminal_of(app: &AppHandle, session: &AgentSession) -> Option<String> {
    let hub = app.try_state::<RemoteHub>()?;
    let sessions = hub.inner.agent_sessions.lock().unwrap();
    let tab = sessions.iter().find(|(_, open)| *open == session);
    tab.map(|(id, _)| id.clone())
}

pub(crate) fn tell(app: &AppHandle, news: &News) {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return;
    };
    mac_alert::send(
        &hub,
        &format!("answerVideo:{}", news.id),
        |phone| {
            let hears = if news.ready {
                phone.push_done
            } else {
                phone.push_error
            };
            hears || news.device == Some(phone.id.as_str())
        },
        |server_id, ts| payload(server_id, news, ts),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_tap_opens_the_chat_the_video_is_in() {
        let news = |terminal| News {
            id: "v1",
            project: "web",
            device: None,
            terminal,
            ready: true,
            title: "Your video is ready",
            body: "How a coupon gets applied",
        };
        let read = |text: String| serde_json::from_str::<Value>(&text).unwrap();
        let open = read(payload("srv", &news(Some("t1")), 7));
        assert_eq!(open["target"], "tellWhen");
        assert_eq!(open["terminalId"], "t1");
        assert_eq!(open["body"], "How a coupon gets applied");
        assert!(read(payload("srv", &news(None), 7))
            .get("terminalId")
            .is_none());
    }
}
