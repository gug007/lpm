//! Each terminal's screen, drawn as its output arrives: what the Mac reads an
//! agent's dialog and input box off for a phone. A replay of the recent output
//! (`ring_seed`) can't stand in for it, as a program that redraws only the cells
//! that change, like Claude Code's timer ticking under an MCP server's form,
//! soon pushes its last full drawing out of what a replay holds.
use crate::termgrid::Grid;
use crate::termvt::Parser;

pub(super) struct Screen {
    grid: Grid,
    parser: Parser,
}

impl Default for Screen {
    fn default() -> Self {
        Screen {
            grid: blank(0, 0),
            parser: Parser::default(),
        }
    }
}

fn blank(cols: u16, rows: u16) -> Grid {
    crate::agent_dialog::dialog_grid(cols, rows).without_history()
}

impl Screen {
    /// Draws `text` on a screen of `cols` × `rows`. One of another size starts
    /// over blank: a program repaints all of itself when its terminal resizes.
    pub(super) fn feed(&mut self, text: &str, (cols, rows): (u16, u16)) {
        let size = (usize::from(cols.max(1)), usize::from(rows.max(1)));
        if (self.grid.cols, self.grid.rows) != size {
            self.grid = blank(cols, rows);
        }
        self.parser.feed(text.as_bytes(), &mut self.grid);
    }

    pub(super) fn grid(&self) -> &Grid {
        &self.grid
    }
}

#[cfg(test)]
mod tests {
    use super::Screen;

    #[test]
    fn keeps_what_was_drawn_long_ago_under_what_keeps_changing() {
        let mut screen = Screen::default();
        screen.feed("\x1b[HMCP server asks\r\n  Name: not set\r\n⏺ 0s", (40, 4));
        for tick in 1..20_000 {
            screen.feed(&format!("\x1b[3;3H{tick}s"), (40, 4));
        }
        let rows = screen.grid().drawn_rows();
        assert_eq!(rows[0], "MCP server asks");
        assert_eq!(rows[1], "  Name: not set");
        assert_eq!(rows[2], "⏺ 19999s");
    }

    #[test]
    fn a_form_reads_after_its_timer_ticked_it_out_of_the_replay() {
        let hub = super::super::RemoteHub::default();
        let form = [
            "⏺ Calling qa-forms · 0s",
            "",
            "  MCP server “qa-forms” requests your input",
            "  Delete the staging database?",
            "",
            "    Accept  ❯ Decline",
            "",
            "  ↑/↓ to navigate · esc to cancel",
        ];
        hub.ring_push("t1", &format!("\x1b[H{}", form.join("\r\n")), (96, 16));
        for tick in 1..10_000 {
            let frame = format!("\x1b[?2026h\x1b[1;22H{tick}s\x1b[16;1H\x1b[?2026l");
            hub.ring_push("t1", &frame, (96, 16));
        }
        let (replay, _) = hub.ring_seed("t1");
        assert!(crate::agent_dialog::read_screen(&replay, 96, 16).is_none());
        let read = hub
            .on_screen("t1", crate::agent_dialog::read_grid)
            .flatten();
        let read = read.expect("the form, still on screen");
        assert_eq!(read.question, "Delete the staging database?");
        assert!(read.mcp_form.is_some());
    }

    #[test]
    fn starts_over_at_a_new_size() {
        let mut screen = Screen::default();
        screen.feed("narrow", (10, 3));
        screen.feed("\x1b[2J\x1b[Hwide", (30, 5));
        assert_eq!((screen.grid().cols, screen.grid().rows), (30, 5));
        assert_eq!(screen.grid().drawn_rows()[0], "wide");
    }
}
