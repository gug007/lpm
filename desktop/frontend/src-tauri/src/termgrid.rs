// Terminal screen model for service panes — the state `tmux capture-pane` used
// to hold for us. A pane's output is a byte stream; what the UI renders is the
// SCREEN that stream draws, so a raw byte ring can't answer "what does this
// pane look like now" (see ptyring.rs for why a replay only approximates it).
//
// The model is tmux's: a fixed rows x cols screen plus a scrollback of the rows
// that have scrolled off the top. Each row remembers whether it ended by
// WRAPPING rather than by a newline, which is what lets `capture` re-join it —
// the `-J` in `capture-pane -p -J`. Escape-sequence decoding lives in termvt.rs;
// this file is only the data model it drives.
use std::collections::VecDeque;

/// Scrollback depth. tmux's default `history-limit` is 2000, which silently
/// capped the CLI's `--lines` ceiling of 10_000; keeping the full 10_000 here
/// means a capture can always answer what it was asked for.
pub const HISTORY_LIMIT: usize = 10_000;

/// Placeholder written into the cell a double-width glyph spills into, so the
/// row's column arithmetic stays true without inventing a character.
const WIDE_CONTINUATION: char = '\0';

/// One screen row. `used` is one past the last column ever written, so trailing
/// cells that were never drawn are not emitted (tmux only writes out a line's
/// populated extent). `wrapped` marks a row whose text continues on the next.
#[derive(Clone)]
pub struct Row {
    cells: Vec<char>,
    used: usize,
    wrapped: bool,
    /// Combining marks attached to a cell, in the order they arrived. A cell is
    /// one `char`, but a grapheme can be several — "e" plus U+0301 is one cell
    /// showing "é", and macOS hands out decomposed text like that in file paths,
    /// so dropping the mark would quietly turn "Café" into "Cafe" in a log.
    /// Sorted by cell, so the ones of a row in Hindi or Thai, which has a mark on
    /// every other letter, are found without a look through them all. Empty (and
    /// unallocated) for the rows that have none, which is nearly all.
    marks: Vec<(usize, char)>,
    /// Cells drawn on a coloured background or in reverse video, only on a grid
    /// that tracks them (`track_highlight`): empty everywhere else.
    lit: Vec<usize>,
    /// Which cells are drawn faint, by column, only on a grid that tracks them
    /// (`track_faint`), whose text leaves them blank.
    faint: Vec<bool>,
    /// Cells drawn red, only on a grid that tracks them (`track_red`).
    red: Vec<usize>,
    /// What each cell is drawn in, by column, only on a grid that tracks it
    /// (`track_ink`). A blank one says what was drawn there before.
    ink: Vec<u32>,
}

impl Row {
    fn blank(cols: usize) -> Self {
        Row {
            cells: vec![' '; cols],
            used: 0,
            wrapped: false,
            marks: Vec::new(),
            lit: Vec::new(),
            faint: Vec::new(),
            red: Vec::new(),
            ink: Vec::new(),
        }
    }

    /// The row's populated extent. Continuation cells of a wide glyph are
    /// placeholders for width, not characters, so they never appear.
    fn text(&self) -> String {
        self.text_with(true)
    }

    /// `text`, with the cells drawn faint left blank or not.
    fn text_with(&self, blank_faint: bool) -> String {
        self.text_before(self.used, blank_faint)
    }

    /// `text_with`, of the cells left of column `end`.
    fn text_before(&self, end: usize, blank_faint: bool) -> String {
        let end = end.min(self.used).min(self.cells.len());
        let mut out = String::with_capacity(end);
        let mut marks = self.marks.iter().peekable();
        for (col, ch) in self.cells[..end].iter().enumerate() {
            let faint = blank_faint && (self.is_faint(col) || self.is_cursor_on_faint(col));
            if *ch != WIDE_CONTINUATION {
                out.push(if faint { ' ' } else { *ch });
            }
            while let Some((_, mark)) = marks.next_if(|(on, _)| *on <= col) {
                if !faint {
                    out.push(*mark);
                }
            }
        }
        out
    }

    fn is_faint(&self, col: usize) -> bool {
        self.faint.get(col) == Some(&true)
    }

    /// The first letter of what's drawn faint, where Claude draws its cursor on it.
    fn is_cursor_on_faint(&self, col: usize) -> bool {
        self.is_faint(col + 1)
            && self.cells[col + 1] != ' '
            && self.lit.contains(&col)
            && !col
                .checked_sub(1)
                .is_some_and(|left| self.lit.contains(&left))
    }

    fn clear(&mut self) {
        self.cells.iter_mut().for_each(|c| *c = ' ');
        self.used = 0;
        self.wrapped = false;
        self.marks.clear();
        self.lit.clear();
        self.faint.clear();
        self.red.clear();
        self.ink.clear();
    }
}

/// A pane's screen plus its scrollback. Cursor is (row, col) into the screen.
pub struct Grid {
    pub cols: usize,
    pub rows: usize,
    screen: Vec<Row>,
    scrollback: VecDeque<Row>,
    /// How many rows the scrollback keeps.
    history: usize,
    pub cursor_row: usize,
    pub cursor_col: usize,
    saved_cursor: (usize, usize),
    /// Inclusive scroll region (DECSTBM); defaults to the whole screen.
    scroll_top: usize,
    scroll_bottom: usize,
    /// Deferred autowrap: writing to the last column parks the cursor there and
    /// wraps only when the NEXT character arrives, so a line that ends exactly
    /// at the right margin doesn't leave a spurious blank row.
    pub wrap_pending: bool,
    pub autowrap: bool,
    /// Screen saved while the alternate screen is active. Alt-screen rows never
    /// enter the scrollback — a full-screen program's redraws are not history.
    alt_saved: Option<(Vec<Row>, usize, usize)>,
    /// (row, col) of the cell most recently drawn into — where a combining mark
    /// that arrives next belongs.
    last_drawn: Option<(usize, usize)>,
    pub title: String,
    /// Rows the scrollback has let go of from its top, so a line can be named
    /// by an absolute number that survives the history being trimmed.
    dropped: usize,
    /// Where the line lpm last typed into the shell started (`mark_anchor`),
    /// until the shell runs it (`cut_to_anchor`).
    anchor: Option<usize>,
    /// The first line of what lpm typed, which is how its echo is recognised.
    /// A later line can be a command of its own, with output worth keeping
    /// above its echo.
    typed: String,
    /// The shell said it was running the typed line before its echo was drawn,
    /// so the cut waits for the line feed that ends the echo, which a wrap is
    /// not.
    cut_after_echo: bool,
    /// Whether rows keep which cells are highlighted (termgrid_lit.rs), and
    /// whether what is drawn now has a coloured background or is reversed.
    track_lit: bool,
    pen_bg: bool,
    pen_inverse: bool,
    /// Whether rows keep which cells are faint, and whether what is drawn now is.
    track_faint: bool,
    pen_faint: bool,
    /// The same, of cells drawn red.
    track_red: bool,
    pen_red: bool,
    /// The same, of the color each is drawn in.
    track_ink: bool,
    pen_ink: u32,
}

impl Grid {
    pub fn new(cols: usize, rows: usize) -> Self {
        let cols = cols.max(1);
        let rows = rows.max(1);
        Grid {
            cols,
            rows,
            screen: (0..rows).map(|_| Row::blank(cols)).collect(),
            scrollback: VecDeque::new(),
            history: HISTORY_LIMIT,
            cursor_row: 0,
            cursor_col: 0,
            saved_cursor: (0, 0),
            scroll_top: 0,
            scroll_bottom: rows - 1,
            wrap_pending: false,
            autowrap: true,
            alt_saved: None,
            last_drawn: None,
            title: String::new(),
            dropped: 0,
            anchor: None,
            typed: String::new(),
            cut_after_echo: false,
            track_lit: false,
            pen_bg: false,
            pen_inverse: false,
            track_faint: false,
            pen_faint: false,
            track_red: false,
            pen_red: false,
            track_ink: false,
            pen_ink: 0,
        }
    }

    /// A grid that keeps no scrollback: only its screen is ever read.
    pub fn without_history(mut self) -> Self {
        self.history = 0;
        self
    }

    fn on_alt_screen(&self) -> bool {
        self.alt_saved.is_some()
    }

    // ---- writing -------------------------------------------------------------

    /// Put one character at the cursor, honouring deferred autowrap. `width` is
    /// the cell count (2 for wide glyphs, which claim the following cell).
    pub fn put(&mut self, ch: char, width: usize) {
        let cols = self.cols;
        let width = width.max(1).min(cols);
        if self.wrap_pending {
            self.screen[self.cursor_row].wrapped = true;
            self.cursor_col = 0;
            self.wrap_pending = false;
            self.next_row();
        }
        if self.cursor_col + width > cols {
            if self.autowrap {
                let row = &mut self.screen[self.cursor_row];
                row.erase(self.cursor_col, cols);
                row.used = row.used.min(self.cursor_col);
                row.wrapped = true;
                self.cursor_col = 0;
                self.next_row();
            } else {
                // Autowrap off: the glyph overwrites the last cell(s) in place.
                self.cursor_col = cols - width;
            }
        }
        let col = self.cursor_col;
        let row = &mut self.screen[self.cursor_row];
        row.split_glyph(col);
        row.split_glyph(col + width);
        row.cells[col] = ch;
        for pad in 1..width {
            row.cells[col + pad] = WIDE_CONTINUATION;
        }
        row.used = row.used.max(col + width);
        row.clear_marks(col, col + width);
        if self.pen_bg || self.pen_inverse {
            row.lit.extend(col..col + width);
        }
        if self.pen_red {
            row.red.extend(col..col + width);
        }
        if self.pen_faint {
            if row.faint.len() < col + width {
                row.faint.resize(col + width, false);
            }
            row.faint[col..col + width].fill(true);
        }
        if self.track_ink {
            if row.ink.len() < col + width {
                row.ink.resize(col + width, 0);
            }
            let faint = if self.pen_faint { ink::FAINT } else { 0 };
            row.ink[col..col + width].fill(self.pen_ink | faint);
        }
        self.last_drawn = Some((self.cursor_row, col));
        if col + width >= cols {
            // Park on the last cell; the wrap happens when the next glyph lands.
            self.cursor_col = cols - 1;
            self.wrap_pending = self.autowrap;
        } else {
            self.cursor_col = col + width;
        }
    }

    /// Attach a zero-width combining mark to the cell just drawn. With nothing
    /// drawn yet, or the cursor somewhere else since, there is nothing to combine
    /// with, and the mark is dropped — which is what a terminal does with a mark
    /// that opens a line.
    pub fn combine(&mut self, mark: char) {
        let Some((at, col)) = self.last_drawn else {
            return;
        };
        let row = &mut self.screen[at];
        let wide = row.cells.get(col + 1) == Some(&WIDE_CONTINUATION);
        let next = (col + 1 + usize::from(wide)).min(self.cols - 1);
        if (self.cursor_row, self.cursor_col) == (at, next) {
            row.add_mark(col, mark);
        }
    }

    /// LF: advance a row, scrolling the region when already at its bottom.
    pub fn line_feed(&mut self) {
        let echoed = self.cut_after_echo && self.echo_ends_here();
        self.next_row();
        if echoed {
            self.cut_after_echo = false;
            self.cut_typed_line();
        }
    }

    fn next_row(&mut self) {
        self.wrap_pending = false;
        if self.cursor_row == self.scroll_bottom {
            self.scroll_up(1);
        } else if self.cursor_row + 1 < self.rows {
            self.cursor_row += 1;
        }
    }

    /// RI: back a row, scrolling the region down when already at its top.
    pub fn reverse_index(&mut self) {
        self.wrap_pending = false;
        if self.cursor_row == self.scroll_top {
            self.scroll_down(1);
        } else {
            self.cursor_row = self.cursor_row.saturating_sub(1);
        }
    }

    /// Roll the scroll region up by `n`, retiring rows into the scrollback only
    /// when the region is the whole screen — a partial region (a pager's status
    /// bar, a progress area) is in-place redraw, not history.
    pub fn scroll_up(&mut self, n: usize) {
        let whole = self.scroll_top == 0 && self.scroll_bottom + 1 == self.rows;
        let keep_history = whole && !self.on_alt_screen();
        for _ in 0..n.min(self.rows) {
            let row = self.screen.remove(self.scroll_top);
            if keep_history {
                self.scrollback.push_back(row);
                while self.scrollback.len() > self.history {
                    self.scrollback.pop_front();
                    self.dropped += 1;
                }
            }
            self.screen
                .insert(self.scroll_bottom, Row::blank(self.cols));
        }
    }

    pub fn scroll_down(&mut self, n: usize) {
        for _ in 0..n.min(self.rows) {
            self.screen.remove(self.scroll_bottom);
            self.screen.insert(self.scroll_top, Row::blank(self.cols));
        }
    }

    // ---- erasing -------------------------------------------------------------

    /// Erase within the cursor's row. `mode`: 0 to end, 1 to start, 2 all. After
    /// a character in the last column the end is past it: that one stays.
    pub fn erase_in_line(&mut self, mode: u16) {
        let cols = self.cols;
        let col = if self.wrap_pending {
            cols
        } else {
            self.cursor_col
        };
        let row = &mut self.screen[self.cursor_row];
        let (from, to) = match mode {
            1 => (0, (col + 1).min(cols)),
            2 => (0, cols),
            _ => (col, cols),
        };
        row.erase(from, to);
        row.wrapped = false;
        row.used = match mode {
            0 => row.used.min(col),
            _ => row.used,
        };
        if mode == 2 {
            row.used = 0;
        }
    }

    /// Erase within the screen. `mode`: 0 to end, 1 to start, 2 all,
    /// 3 all + scrollback.
    pub fn erase_in_display(&mut self, mode: u16) {
        match mode {
            1 => {
                for r in 0..self.cursor_row {
                    self.screen[r].clear();
                }
                self.erase_in_line(1);
            }
            2 | 3 => {
                for row in self.screen.iter_mut() {
                    row.clear();
                }
                if mode == 3 {
                    self.clear_history();
                }
            }
            _ => {
                self.erase_in_line(0);
                for r in (self.cursor_row + 1)..self.rows {
                    self.screen[r].clear();
                }
            }
        }
    }

    pub fn erase_chars(&mut self, n: usize) {
        let col = self.cursor_col;
        let end = (col + n.max(1)).min(self.cols);
        self.screen[self.cursor_row].erase(col, end);
    }

    pub fn insert_chars(&mut self, n: usize) {
        let col = self.cursor_col;
        let cols = self.cols;
        let n = n.max(1).min(cols - col);
        let row = &mut self.screen[self.cursor_row];
        row.insert(col, n);
        row.used = (row.used + n).min(cols);
    }

    pub fn delete_chars(&mut self, n: usize) {
        let col = self.cursor_col;
        let cols = self.cols;
        let n = n.max(1).min(cols - col);
        let row = &mut self.screen[self.cursor_row];
        row.delete(col, n);
        row.used = row.used.saturating_sub(n).max(col);
    }

    /// IL/DL operate inside the scroll region, below the cursor row.
    pub fn insert_lines(&mut self, n: usize) {
        if self.cursor_row < self.scroll_top || self.cursor_row > self.scroll_bottom {
            return;
        }
        for _ in 0..n.max(1).min(self.rows) {
            self.screen.remove(self.scroll_bottom);
            self.screen.insert(self.cursor_row, Row::blank(self.cols));
        }
    }

    pub fn delete_lines(&mut self, n: usize) {
        if self.cursor_row < self.scroll_top || self.cursor_row > self.scroll_bottom {
            return;
        }
        for _ in 0..n.max(1).min(self.rows) {
            self.screen.remove(self.cursor_row);
            self.screen
                .insert(self.scroll_bottom, Row::blank(self.cols));
        }
    }

    // ---- cursor + modes ------------------------------------------------------

    pub fn move_to(&mut self, row: usize, col: usize) {
        self.cursor_row = row.min(self.rows - 1);
        self.cursor_col = col.min(self.cols - 1);
        self.wrap_pending = false;
    }

    /// CUU/CUD stop at the scroll region's edge when the cursor starts inside
    /// it, so a program redrawing a bounded area can't walk out of it.
    pub fn cursor_up(&mut self, n: usize) {
        let limit = if self.cursor_row >= self.scroll_top {
            self.scroll_top
        } else {
            0
        };
        self.cursor_row = self.cursor_row.saturating_sub(n).max(limit);
        self.wrap_pending = false;
    }

    pub fn cursor_down(&mut self, n: usize) {
        let limit = if self.cursor_row <= self.scroll_bottom {
            self.scroll_bottom
        } else {
            self.rows - 1
        };
        self.cursor_row = (self.cursor_row + n).min(limit);
        self.wrap_pending = false;
    }

    pub fn cursor_left(&mut self, n: usize) {
        self.cursor_col = self.cursor_col.saturating_sub(n);
        self.wrap_pending = false;
    }

    pub fn cursor_right(&mut self, n: usize) {
        self.cursor_col = (self.cursor_col + n).min(self.cols - 1);
        self.wrap_pending = false;
    }

    pub fn save_cursor(&mut self) {
        self.saved_cursor = (self.cursor_row, self.cursor_col);
    }

    pub fn restore_cursor(&mut self) {
        let (r, c) = self.saved_cursor;
        self.move_to(r, c);
    }

    pub fn set_scroll_region(&mut self, top: usize, bottom: usize) {
        if top < bottom && bottom < self.rows {
            self.scroll_top = top;
            self.scroll_bottom = bottom;
        } else {
            self.scroll_top = 0;
            self.scroll_bottom = self.rows - 1;
        }
        self.move_to(self.scroll_top, 0);
    }

    pub fn enter_alt_screen(&mut self) {
        if self.alt_saved.is_some() {
            return;
        }
        self.alt_saved = Some((self.screen.clone(), self.cursor_row, self.cursor_col));
        self.screen = (0..self.rows).map(|_| Row::blank(self.cols)).collect();
        self.move_to(0, 0);
    }

    pub fn leave_alt_screen(&mut self) {
        if let Some((screen, row, col)) = self.alt_saved.take() {
            self.screen = screen;
            self.move_to(row, col);
        }
    }

    /// RIS — everything but the scrollback, which tmux also keeps across a reset.
    pub fn reset(&mut self) {
        self.alt_saved = None;
        self.last_drawn = None;
        for row in self.screen.iter_mut() {
            row.clear();
        }
        self.scroll_top = 0;
        self.scroll_bottom = self.rows - 1;
        self.autowrap = true;
        self.move_to(0, 0);
    }

    /// Drop the scrollback, keeping the visible screen — tmux's `clear-history`.
    pub fn clear_history(&mut self) {
        self.dropped += self.scrollback.len();
        self.scrollback.clear();
    }

    // ---- the typed line ------------------------------------------------------

    fn line(&self) -> usize {
        self.dropped + self.scrollback.len() + self.cursor_row
    }

    /// Remember the cursor's line as lpm types a line into the shell: the
    /// terminal's echo of it, and the shell's prompt with it again, draw from
    /// here.
    pub fn mark_anchor(&mut self, typed: &str) {
        self.anchor = Some(self.line());
        self.typed = typed.lines().next().unwrap_or("").trim_end().to_string();
        self.cut_after_echo = false;
    }

    /// The shell has started running the typed line: drop the rows from the
    /// anchor down to the cursor's, so the output reads from where the line was
    /// typed. ConPTY passes the shell's mark through ahead of what it has yet to
    /// draw: the echo, leaving the cursor partway along the prompt, or when its
    /// next frame runs late the prompt too, leaving nothing drawn at all. Either
    /// way the cut waits for the echo, and the row can't be told from the output
    /// by where it is, because one frame can hold the prompt, the echo and the
    /// first output. A full-screen program or a scroll region is left alone, as
    /// is an anchor the scrollback has already let go of.
    pub fn cut_to_anchor(&mut self) {
        let Some(anchor) = self.anchor else {
            return;
        };
        if self.cursor_col > 0 || self.blank_from(anchor) {
            self.cut_after_echo = true;
        } else {
            self.cut_typed_line();
        }
    }

    fn blank_from(&self, anchor: usize) -> bool {
        self.scrollback
            .iter()
            .chain(&self.screen)
            .take(self.scrollback.len() + self.cursor_row + 1)
            .skip(anchor.saturating_sub(self.dropped))
            .all(|row| row.text().trim().is_empty())
    }

    fn echo_ends_here(&self) -> bool {
        let first = (0..self.cursor_row)
            .rev()
            .take_while(|&row| self.screen[row].wrapped)
            .last()
            .unwrap_or(self.cursor_row);
        let line: String = self.screen[first..=self.cursor_row]
            .iter()
            .map(Row::text)
            .collect();
        line.trim_end().ends_with(&self.typed)
    }

    fn cut_typed_line(&mut self) {
        let Some(anchor) = self.anchor.take() else {
            return;
        };
        let whole = self.scroll_top == 0 && self.scroll_bottom + 1 == self.rows;
        if self.on_alt_screen() || !whole || anchor < self.dropped {
            return;
        }
        let start = anchor - self.dropped;
        let end = self.scrollback.len() + self.cursor_row;
        if start >= end {
            return;
        }
        let mut rows: Vec<Row> = self
            .scrollback
            .drain(..)
            .chain(self.screen.drain(..))
            .collect();
        rows.drain(start..end);
        // Keep the cursor on the screen row it was on where the history allows.
        let top = start - start.min(self.cursor_row);
        let mut screen = rows.split_off(top);
        screen.resize_with(self.rows, || Row::blank(self.cols));
        self.scrollback = rows.into();
        self.screen = screen;
        self.cursor_row = start - top;
        self.wrap_pending = false;
        self.last_drawn = None;
    }

    // ---- reading -------------------------------------------------------------

    /// The screen's rows, top first, without the scrollback.
    pub fn screen_rows(&self) -> Vec<String> {
        self.screen.iter().map(Row::text).collect()
    }

    /// `capture-pane -p -J -S -<history>`: the last `history` scrollback rows
    /// followed by the whole screen, with wrapped rows re-joined into one line.
    /// Like tmux, the result can exceed `history` lines — the screen is always
    /// included in full — which is why callers tail it themselves.
    pub fn capture(&self, history: usize) -> String {
        let skip = self.scrollback.len().saturating_sub(history);
        let rows = self.scrollback.iter().skip(skip).chain(self.screen.iter());

        let mut out = String::new();
        let mut first = true;
        let mut open = false; // previous row wrapped, so this one continues it
        for row in rows {
            if !open && !first {
                out.push('\n');
            }
            out.push_str(&row.text());
            first = false;
            open = row.wrapped;
        }
        out
    }
}

#[path = "termgrid_glyph.rs"]
mod glyph;

#[path = "termgrid_lit.rs"]
mod lit;

#[path = "termgrid_ink.rs"]
mod ink;

#[path = "termgrid_panel.rs"]
mod panel;
