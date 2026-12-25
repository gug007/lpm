// Why a run couldn't start, short enough for a notification: the words its page
// shows, without credentials or whose home folder it is.
use super::*;

const REASON_CHARS: usize = 240;

pub(super) fn of(result: &str, note: Option<&str>) -> Option<String> {
    if result != ERROR {
        return None;
    }
    let note = crate::crashreport::hide_url_login(note?, "");
    let note = crate::crashreport::hide_private(&note);
    let line = note.split_whitespace().collect::<Vec<_>>().join(" ");
    first_line(&line, REASON_CHARS)
}

#[cfg(test)]
#[path = "reason_tests.rs"]
mod tests;
