// Telling the person an agent's `lpm signin` waits on them, in words the
// banner here and the phone's notification share.
use super::approval::{Request, APPROVING, CODE};
use crate::rt::AppHandle;

/// A notification when the person isn't looking at lpm, here and on the phone.
pub(crate) fn tell_person(app: &AppHandle, req: &Request) {
    if !crate::statusnotify::window_attended(app) {
        let (title, line) = notice_words(req);
        crate::statusnotify::notify_now(app, &title, &format!("{line}. Open lpm to answer."));
    }
    crate::remote::push_signin_request(app, req);
}

pub(crate) fn who(req: &Request) -> &str {
    if req.agent.is_empty() {
        "An agent"
    } else {
        &req.agent
    }
}

/// (title, line) of a notification about a request: "Sign-in needed ·
/// github.com" and who asks in which project, and why.
pub(crate) fn notice_words(req: &Request) -> (String, String) {
    let place = match (req.project.is_empty(), req.machine.is_empty()) {
        (true, _) => String::new(),
        (false, true) => format!(" in {}", crate::config::project_display_name(&req.project)),
        (false, false) => format!(" in {} on {}", req.project, req.machine),
    };
    if req.stage == CODE {
        let what = match req.refused_codes {
            0 => format!("type the code {} asks for", req.site),
            _ => req.note.trim_end_matches('.').to_string(),
        };
        return (
            format!("Sign-in code needed · {}", req.site),
            format!("{}{place} is signing in: {what}", who(req)),
        );
    }
    if req.stage == APPROVING {
        return (
            format!("Approve the sign-in · {}", req.site),
            format!(
                "{}{place} is signing in: {} waits for you to approve it",
                who(req),
                req.site
            ),
        );
    }
    let mut reason: String = req.reason.chars().take(80).collect();
    if req.reason.chars().nth(80).is_some() {
        reason.push('…');
    }
    let line = if reason.is_empty() {
        format!("{}{place} needs you to sign in", who(req))
    } else {
        format!("{}{place}: “{reason}”", who(req))
    };
    (format!("Sign-in needed · {}", req.site), line)
}
