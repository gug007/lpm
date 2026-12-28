// Which cells a grid drew highlighted: on a coloured background, or in reverse
// video. Only a grid that asks for it keeps them (an agent's dialog, whose form
// marks the question on screen that way); every other grid skips SGR. Faint
// cells likewise, for an agent's input box, where Claude shows a suggestion faint,
// and red ones, for what a form says is wrong with a field.
use super::ink::{ink_of, PALETTE};
use super::{Grid, WIDE_CONTINUATION};

/// How far a theme's red stands out from its green and blue.
const RED_LEAD: u16 = 60;

/// What colour `n` of the 256 is, past the 16 a theme sets.
fn palette_rgb(n: u16) -> [u16; 3] {
    if n > 231 {
        return [0; 3];
    }
    [36, 6, 1].map(|unit| match (n - 16) / unit % 6 {
        0 => 0,
        level => level * 40 + 55,
    })
}

fn is_red(color: &[u16]) -> bool {
    let [r, g, b] = match color {
        [5, n, ..] if *n < 16 => return matches!(n, 1 | 9),
        [5, n, ..] => palette_rgb(*n),
        [2, r, g, b, ..] => [*r, *g, *b],
        _ => return false,
    };
    r > g + RED_LEAD && r > b + RED_LEAD
}

impl Grid {
    /// Keep, from now on, which cells are drawn highlighted.
    pub fn track_highlight(&mut self) {
        self.track_lit = true;
    }

    /// SGR: whether what is drawn next is highlighted. An extended colour's
    /// numbers (`38;2;r;g;b`, `48;5;n`) are skipped, so none of them reads as a
    /// code of its own.
    pub fn sgr(&mut self, params: &[u16]) {
        if !self.track_lit && !self.track_faint && !self.track_red && !self.track_ink {
            return;
        }
        if params.is_empty() {
            self.reset_pen();
        }
        let mut i = 0;
        while i < params.len() {
            match params[i] {
                0 => self.reset_pen(),
                2 => self.pen_faint = self.track_faint,
                22 => self.pen_faint = false,
                7 => self.pen_inverse = true,
                27 => self.pen_inverse = false,
                40..=47 | 100..=107 => self.pen_bg = true,
                49 => self.pen_bg = false,
                n @ (30..=37 | 90..=97) => {
                    self.pen_red = self.track_red && n % 10 == 1;
                    let bright = if n >= 90 { 8 } else { 0 };
                    self.pen_ink = PALETTE | u32::from(n % 10 + bright);
                }
                39 => (self.pen_red, self.pen_ink) = (false, 0),
                n @ (38 | 48 | 58) => {
                    if n == 48 {
                        self.pen_bg = true;
                    } else if n == 38 {
                        self.pen_red = self.track_red && is_red(&params[i + 1..]);
                        self.pen_ink = ink_of(&params[i + 1..]);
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

    fn reset_pen(&mut self) {
        (self.pen_bg, self.pen_inverse, self.pen_faint) = (false, false, false);
        (self.pen_red, self.pen_ink) = (false, 0);
    }

    /// Keep, from now on, which cells are drawn red.
    pub fn track_red(&mut self) {
        self.track_red = true;
    }

    /// Whether the first character on screen row `row` is drawn red.
    pub fn starts_red(&self, row: usize) -> bool {
        self.screen.get(row).is_some_and(|row| {
            let first = row.cells.iter().position(|ch| *ch != ' ');
            first.is_some_and(|col| row.red.contains(&col))
        })
    }

    /// Keep, from now on, which cells are drawn faint, and leave them blank in
    /// the grid's text.
    pub fn track_faint(&mut self) {
        self.track_faint = true;
    }

    /// The text on screen row `row` left of its first highlighted cell, or None
    /// when none is.
    pub fn unlit_before(&self, row: usize) -> Option<String> {
        let row = self.screen.get(row)?;
        Some(row.text_before(*row.lit.iter().min()?, false))
    }

    /// The highlighted cells' text on screen row `row`, left to right.
    pub fn lit_text(&self, row: usize) -> String {
        let Some(row) = self.screen.get(row) else {
            return String::new();
        };
        let own = self.own_cols();
        let mut cols = row.lit.clone();
        cols.retain(|col| *col < own);
        cols.sort_unstable();
        cols.dedup();
        let mut lit = String::new();
        for col in cols {
            if let Some(ch) = row.cells.get(col).filter(|ch| **ch != WIDE_CONTINUATION) {
                lit.push(*ch);
                lit.extend(row.marks_on(col));
            }
        }
        lit
    }
}

#[cfg(test)]
mod tests {
    use super::is_red;

    #[test]
    fn an_errors_red_is_red_in_every_palette_a_theme_draws_it_in() {
        for red in [
            &[5, 1][..],
            &[5, 9],
            &[5, 131],
            &[5, 160],
            &[5, 196],
            &[5, 211],
            &[2, 255, 107, 128],
            &[2, 171, 43, 63],
        ] {
            assert!(is_red(red), "{red:?}");
        }
        for other in [
            &[5, 7][..],
            &[5, 114],
            &[5, 153],
            &[5, 246],
            &[5, 255],
            &[2, 153, 153, 153],
            &[2, 177, 185, 249],
            &[],
        ] {
            assert!(!is_red(other), "{other:?}");
        }
    }
}
