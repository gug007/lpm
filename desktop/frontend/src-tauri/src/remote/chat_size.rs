//! The size a terminal takes while a phone shows it as a chat. A chat draws no
//! screen, but the questions it asks are read off the terminal's, which the
//! phone's own terminal view may have left a few rows high, or which nothing has
//! sized since it opened. With nothing showing the terminal, no one else makes it
//! big enough. The twin of coveredSize.ts, which does it for a window here.
use crate::control::ControlState;
use crate::pty;
use crate::rt::AppHandle;
use tauri::Manager;

const COLS: u16 = 80;
const ROWS: u16 = 45;

fn covered_size((cols, rows): (u16, u16)) -> Option<(u16, u16)> {
    (cols < COLS || rows < ROWS).then(|| (cols.max(COLS), rows.max(ROWS)))
}

pub(super) fn fit(app: &AppHandle, terminal: &str) {
    if app.state::<ControlState>().owner_of(terminal).is_some() {
        return;
    }
    let dims = pty::remote_dims(&app.state::<pty::PtyState>(), terminal);
    if let Some((cols, rows)) = dims.and_then(covered_size) {
        let _ = pty::remote_resize(app, terminal, cols, rows);
    }
}

#[cfg(test)]
mod tests {
    use super::covered_size;

    #[test]
    fn a_terminal_left_at_a_phones_size_grows_and_a_big_one_stays() {
        assert_eq!(covered_size((51, 21)), Some((80, 45)));
        assert_eq!(covered_size((120, 24)), Some((120, 45)));
        assert_eq!(covered_size((80, 45)), None);
        assert_eq!(covered_size((200, 60)), None);
    }
}
