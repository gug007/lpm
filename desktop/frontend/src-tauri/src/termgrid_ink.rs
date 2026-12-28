// What a grid drew each cell in, only on one that asks for it (an agent's dialog,
// whose answers and what describes them are told apart by it). The twin of
// src/components/terminal/rowInk.ts.
use super::{Grid, Row, WIDE_CONTINUATION};
use std::cell::OnceCell;
use std::collections::HashMap;

/// A colour as one number: 0 is the terminal's own.
pub(super) const PALETTE: u32 = 1 << 24;
const RGB: u32 = 2 << 24;
pub(super) const FAINT: u32 = 1 << 31;
const MARKERS: [char; 6] = ['❯', '›', '>', '▶', '↑', '↓'];

/// The colour an extended one's numbers, past the 38, name.
pub(super) fn ink_of(color: &[u16]) -> u32 {
    let byte = |n: &u16| u32::from(*n) & 0xff;
    match color {
        [5, n, ..] => PALETTE | byte(n),
        [2, r, g, b, ..] => RGB | byte(r) << 16 | byte(g) << 8 | byte(b),
        _ => 0,
    }
}

/// A row's text, the same with the highlight's marker on it, or an arrow where
/// answers are left out.
fn unmarked(row: &str) -> String {
    row.replacen(MARKERS, " ", 1).trim_end().to_string()
}

impl Row {
    /// What the character `at` of the row's text is drawn in, or its last one.
    fn ink_at(&self, at: Option<usize>, cols: usize) -> Option<u32> {
        let mut chars = 0;
        let mut last = None;
        for (col, ch) in self.cells.iter().enumerate().take(cols) {
            if *ch == WIDE_CONTINUATION {
                continue;
            }
            let ink = self.ink.get(col).copied().unwrap_or_default();
            chars += 1 + self.marks_on(col).count();
            if at.is_some_and(|at| chars > at) {
                return Some(ink);
            }
            if *ch != ' ' {
                last = Some(ink);
            }
        }
        last.filter(|_| at.is_none())
    }
}

impl Grid {
    /// Keep, from now on, what each cell is drawn in.
    pub fn track_ink(&mut self) {
        self.track_ink = true;
    }

    /// Reads what a character of a row is drawn in, its last one without a place, by
    /// the row's text (`drawn`, its `drawn_rows`): None for a row that isn't on screen, or is there
    /// twice and not drawn alike.
    pub fn inks<'a>(
        &'a self,
        drawn: &'a [String],
    ) -> impl Fn(&str, Option<usize>) -> Option<u32> + 'a {
        let cols = self.own_cols();
        let rows: OnceCell<HashMap<String, Vec<usize>>> = OnceCell::new();
        move |text, at| {
            let rows = rows.get_or_init(|| {
                let mut found: HashMap<String, Vec<usize>> = HashMap::new();
                for (i, row) in drawn.iter().enumerate() {
                    found.entry(unmarked(row)).or_default().push(i);
                }
                found
            });
            let mut inks = rows
                .get(&unmarked(text))?
                .iter()
                .map(|&row| self.screen[row].ink_at(at, cols));
            let first = inks.next()?;
            first.filter(|_| inks.all(|ink| ink == first))
        }
    }
}

#[cfg(test)]
#[path = "termgrid_ink_tests.rs"]
mod tests;
