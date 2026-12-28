//! A text field's value in an MCP server's form, which Claude Code writes over as many
//! rows as it takes, each at the column of the first and in its colour.
use super::indent;
use super::mcp::{McpFieldKind, McpFormField};
use super::wrap::{join_wrapped, text_width, Ink};

/// While a text is written its rows end sooner, and hold only so much.
const CURSOR_COLS: usize = 5;
const WRITING_COLS: usize = 61;
/// A value the screen has no room for ends in "…" this close to its edge.
const CUT_SLACK: usize = 8;

/// How the form's rows are drawn.
pub(super) struct Drawn<'a> {
    pub wrong: &'a dyn Fn(usize) -> bool,
    pub cols: usize,
    pub ink: Ink<'a>,
    /// What the hint is drawn in, as is what a field is for.
    pub grey: Option<u32>,
}

/// The last row of the value read last, while the rows under it may carry it on.
pub(super) struct ValueRow<'a> {
    row: &'a str,
    /// The column it starts at.
    at: usize,
    ink: u32,
}

impl Drawn<'_> {
    /// Marks `field` where `row`, the last of its value, has no room for the rest.
    pub(super) fn cut_short(&self, field: &mut McpFormField, row: &str) {
        field.cut = !field.current
            && field.kind != Some(McpFieldKind::List)
            && field.value.ends_with('…')
            && text_width(row.trim_end()) + CUT_SLACK >= self.cols;
    }

    /// `row`, where `value` starts at its character `at`.
    pub(super) fn value<'a>(&self, row: &'a str, at: usize, value: &str) -> Option<ValueRow<'a>> {
        if value.is_empty() {
            return None;
        }
        let ink = (self.ink)(row, Some(at)).filter(|drawn| Some(*drawn) != self.grey)?;
        let before: String = row.chars().take(at).collect();
        let at = text_width(&before);
        Some(ValueRow { row, at, ink })
    }

    /// Adds `row` to the value of `field` where it carries on `above`.
    pub(super) fn carry_on<'a>(
        &self,
        above: ValueRow,
        field: &mut McpFormField,
        row: &'a str,
    ) -> Option<ValueRow<'a>> {
        let at = indent(row);
        if at != above.at || (self.ink)(row, Some(at)) != Some(above.ink) {
            return None;
        }
        let edge = if field.current {
            let writing = above.at + WRITING_COLS;
            self.cols.saturating_sub(CURSOR_COLS).min(writing)
        } else {
            self.cols
        };
        join_wrapped(&mut field.value, above.row, row, edge);
        let ink = above.ink;
        Some(ValueRow { row, at, ink })
    }
}
