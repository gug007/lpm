// Which cells a grid drew highlighted: on a coloured background, or in reverse
// video. Only a grid that asks for it keeps them (an agent's dialog, whose form
// marks the question on screen that way); every other grid skips SGR. Faint
// cells likewise, for an agent's input box, where Claude shows a suggestion faint.
use super::{Grid, WIDE_CONTINUATION};

impl Grid {
    /// Keep, from now on, which cells are drawn highlighted.
    pub fn track_highlight(&mut self) {
        self.track_lit = true;
    }

    /// SGR: whether what is drawn next is highlighted. An extended colour's
    /// numbers (`38;2;r;g;b`, `48;5;n`) are skipped, so none of them reads as a
    /// code of its own.
    pub fn sgr(&mut self, params: &[u16]) {
        if !self.track_lit && !self.track_faint {
            return;
        }
        if params.is_empty() {
            (self.pen_bg, self.pen_inverse, self.pen_faint) = (false, false, false);
        }
        let mut i = 0;
        while i < params.len() {
            match params[i] {
                0 => (self.pen_bg, self.pen_inverse, self.pen_faint) = (false, false, false),
                2 => self.pen_faint = self.track_faint,
                22 => self.pen_faint = false,
                7 => self.pen_inverse = true,
                27 => self.pen_inverse = false,
                40..=47 | 100..=107 => self.pen_bg = true,
                49 => self.pen_bg = false,
                n @ (38 | 48 | 58) => {
                    if n == 48 {
                        self.pen_bg = true;
                    }
                    i += match params.get(i + 1) {
                        Some(5) => 2,
                        Some(2) => 4,
                        _ => 0,
                    };
                }
                _ => {}
            }
            i += 1;
        }
    }

    /// Keep, from now on, which cells are drawn faint, and leave them blank in
    /// the grid's text.
    pub fn track_faint(&mut self) {
        self.track_faint = true;
    }

    /// The screen's rows as drawn, faint cells and all, on a grid that tracks them.
    pub fn drawn_rows(&self) -> Vec<String> {
        self.screen.iter().map(|row| row.text_with(false)).collect()
    }

    /// The highlighted cells' text on screen row `row`, left to right.
    pub fn lit_text(&self, row: usize) -> String {
        let Some(row) = self.screen.get(row) else {
            return String::new();
        };
        let mut cols = row.lit.clone();
        cols.sort_unstable();
        cols.dedup();
        cols.into_iter()
            .filter_map(|col| row.cells.get(col))
            .filter(|ch| **ch != WIDE_CONTINUATION)
            .collect()
    }
}
