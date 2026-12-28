// Characters that aren't one cell each: marks drawn on the letter before them, and
// wide glyphs, drawn over two cells.
use super::{Row, WIDE_CONTINUATION};

impl Row {
    /// The combining marks on a cell.
    pub(super) fn marks_on(&self, col: usize) -> impl Iterator<Item = char> + '_ {
        let on = self.marks[self.first_mark(col)..].iter();
        on.take_while(move |(c, _)| *c == col)
            .map(|(_, mark)| *mark)
    }

    /// Where the marks on the cells from `col` on start.
    pub(super) fn first_mark(&self, col: usize) -> usize {
        self.marks.partition_point(|(c, _)| *c < col)
    }

    /// Attach a combining mark to a cell, bounded so a stream of marks aimed at
    /// one cell cannot grow the row without limit.
    pub(super) fn add_mark(&mut self, col: usize, mark: char) {
        const MAX_MARKS: usize = 8;
        if self.marks_on(col).count() < MAX_MARKS {
            self.marks.insert(self.first_mark(col + 1), (col, mark));
        }
    }

    /// Blank the cells from `from` up to `to`.
    pub(super) fn erase(&mut self, from: usize, to: usize) {
        self.split_glyph(from);
        self.split_glyph(to);
        self.cells[from..to].fill(' ');
        self.clear_marks(from, to);
    }

    /// Blank the wide glyph that reaches from the cell before `col` into it, if
    /// one does: half of it is about to go, and no terminal keeps the other half.
    pub(super) fn split_glyph(&mut self, col: usize) {
        if col > 0 && self.cells.get(col) == Some(&WIDE_CONTINUATION) {
            self.cells[col - 1..=col].fill(' ');
            self.clear_marks(col - 1, col + 1);
        }
    }

    pub(super) fn clear_marks(&mut self, from: usize, to: usize) {
        self.marks.drain(self.first_mark(from)..self.first_mark(to));
        self.lit.retain(|col| *col < from || *col >= to);
        self.red.retain(|col| *col < from || *col >= to);
        let end = to.min(self.faint.len());
        if from < end {
            self.faint[from..end].fill(false);
        }
    }

    /// Move the cells from `col` on `n` to the right, off the row's end, and blank
    /// the ones they leave.
    pub(super) fn insert(&mut self, col: usize, n: usize) {
        let cols = self.cells.len();
        self.split_glyph(col);
        self.split_glyph(cols - n);
        self.cells[col..].rotate_right(n);
        self.cells[col..col + n].fill(' ');
        let marks = self.marks.split_off(self.first_mark(col));
        self.clear_marks(col, cols);
        let moved = marks.into_iter().map(|(c, mark)| (c + n, mark));
        self.marks.extend(moved.filter(|(c, _)| *c < cols));
    }

    /// Take out the `n` cells from `col` on, and move up the ones after them.
    pub(super) fn delete(&mut self, col: usize, n: usize) {
        let cols = self.cells.len();
        self.split_glyph(col);
        self.split_glyph(col + n);
        self.cells[col..].rotate_left(n);
        self.cells[cols - n..].fill(' ');
        let marks = self.marks.split_off(self.first_mark(col + n));
        self.clear_marks(col, cols);
        let moved = marks.into_iter().map(|(c, mark)| (c - n, mark));
        self.marks.extend(moved);
    }
}

#[cfg(test)]
#[path = "termgrid_glyph_tests.rs"]
mod tests;
