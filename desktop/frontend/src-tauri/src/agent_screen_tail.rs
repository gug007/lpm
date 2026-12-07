//! What a waiting agent's terminal ends with, for a question that can't be read
//! as a choice: its last rows that hold words, without the rules and box sides
//! drawn around them. The twin of src/conversation/screenTail.ts, which the
//! desktop reads it with: keep the two in step.

const MAX_ROWS: usize = 8;
const SIDES: &[char] = &['│', '┃', '║'];
const DRAWN: &[char] = &[
    '─', '━', '═', '╌', '╍', '┄', '┅', '┈', '┉', '│', '┃', '║', '╭', '╮', '╰', '╯', '┌', '┐', '└',
    '┘', '├', '┤', '┬', '┴', '┼', '▔', '▁',
];

fn is_rule(row: &str) -> bool {
    let row = row.trim();
    row.chars().count() >= 20 && row.chars().all(|c| c == '─' || c == '━')
}

fn is_input(row: &str) -> bool {
    let mut chars = row.trim_start().chars();
    matches!(chars.next(), Some('❯' | '›' | '>')) && chars.next().is_none_or(char::is_whitespace)
}

fn without_sides(row: &str) -> &str {
    let mut row = row;
    if let Some(rest) = row.trim_start().strip_prefix(SIDES) {
        row = rest.strip_prefix(char::is_whitespace).unwrap_or(rest);
    }
    if let Some(rest) = row.trim_end().strip_suffix(SIDES) {
        row = rest.strip_suffix(char::is_whitespace).unwrap_or(rest);
    }
    row.trim_end()
}

fn drawn(row: &str) -> bool {
    row.chars().all(|c| c.is_whitespace() || DRAWN.contains(&c))
}

pub(crate) fn screen_tail(rows: &[String]) -> Vec<String> {
    // The agent's own input box, between two rules: nothing on screen asks.
    let rules: Vec<usize> = (0..rows.len()).filter(|&i| is_rule(&rows[i])).collect();
    if rules.len() >= 2
        && rows
            .get(rules[rules.len() - 2] + 1)
            .is_some_and(|row| is_input(row))
    {
        return Vec::new();
    }
    let kept: Vec<&str> = rows
        .iter()
        .map(|row| without_sides(row))
        .filter(|row| !drawn(row))
        .collect();
    let kept = &kept[kept.len().saturating_sub(MAX_ROWS)..];
    let indent = kept
        .iter()
        .map(|row| row.chars().take_while(|c| c.is_whitespace()).count())
        .min()
        .unwrap_or(0);
    kept.iter()
        .map(|row| row.chars().skip(indent).collect())
        .collect()
}

#[cfg(test)]
#[path = "agent_screen_tail_tests.rs"]
mod tests;
