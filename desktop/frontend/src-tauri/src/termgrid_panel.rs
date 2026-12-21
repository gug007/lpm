// In a wide terminal Claude Code lists the files a session changed in a panel
// beside what it says. The panel's edge runs down the whole screen while Claude
// asks something, and down to its input box while it doesn't. The twin of
// src/components/terminal/sidePanel.ts.
use super::Grid;

const EDGE: char = '│';
/// A narrower terminal has no room for the panel.
const PANEL_COLS: usize = 100;
const MIN_COLS: usize = 40;

impl Grid {
    /// How many columns are the agent's own: those left of a panel beside them.
    pub fn own_cols(&self) -> usize {
        if self.cols < PANEL_COLS {
            return self.cols;
        }
        let is_edge = |col: usize| self.screen.iter().all(|row| row.cells.get(col) == Some(&EDGE));
        (MIN_COLS..self.cols)
            .find(|&col| is_edge(col))
            .unwrap_or(self.cols)
    }

    /// The screen's rows as drawn, faint cells and all, without a panel the agent
    /// draws beside them.
    pub fn drawn_rows(&self) -> Vec<String> {
        let cols = self.own_cols();
        let text = |row: &super::Row| row.text_before(cols, false);
        if cols == self.cols {
            return self.screen.iter().map(text).collect();
        }
        let cut = |row| text(row).trim_end().to_string();
        self.screen.iter().map(cut).collect()
    }
}

#[cfg(test)]
#[path = "termgrid_panel_tests.rs"]
mod tests;
