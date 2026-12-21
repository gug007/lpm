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
// A longer dialog than this is left cut, and its card says so.
const MAX_ROWS: u16 = 300;

/// With `folded` rows of a dialog's top cut off, tall enough for those too.
fn covered_size((cols, rows): (u16, u16), folded: u16) -> Option<(u16, u16)> {
    let whole = match folded {
        0 => 0,
        _ => rows.saturating_add(folded).saturating_add(1).min(MAX_ROWS),
    };
    let size = (cols.max(COLS), rows.max(ROWS).max(whole));
    (size != (cols, rows)).then_some(size)
}

pub(super) fn fit(app: &AppHandle, terminal: &str) {
    unfold(app, terminal, 0);
}

/// Claude folds the top of a dialog its terminal is too short for: one nobody
/// sees takes the `folded` rows too, and Claude draws the dialog whole. Whether
/// it grew.
pub(super) fn unfold(app: &AppHandle, terminal: &str, folded: u16) -> bool {
    if app.state::<ControlState>().owner_of(terminal).is_some() {
        return false;
    }
    let dims = pty::remote_dims(&app.state::<pty::PtyState>(), terminal);
    dims.and_then(|dims| covered_size(dims, folded))
        .is_some_and(|(cols, rows)| pty::remote_resize(app, terminal, cols, rows).is_ok())
}

#[cfg(test)]
mod tests {
    use super::covered_size;

    #[test]
    fn a_terminal_left_at_a_phones_size_grows_and_a_big_one_stays() {
        assert_eq!(covered_size((51, 21), 0), Some((80, 45)));
        assert_eq!(covered_size((120, 24), 0), Some((120, 45)));
        assert_eq!(covered_size((80, 45), 0), None);
        assert_eq!(covered_size((200, 60), 0), None);
    }

    #[test]
    fn a_folded_dialog_gets_the_rows_it_lacks_up_to_a_limit() {
        assert_eq!(covered_size((80, 45), 6), Some((80, 52)));
        assert_eq!(covered_size((80, 290), 400), Some((80, 300)));
        assert_eq!(covered_size((80, 300), 400), None);
    }
}
