//! Reading a shell command, only as far as it takes to add to its end.

/// The words of the last command in `a && b`, or None where something added at
/// the end could land anywhere but in that command: a pipe, a redirect, a
/// comment, a second line, or a quote left open.
pub(super) fn last_command(line: &str) -> Option<Vec<String>> {
    let mut words: Vec<String> = Vec::new();
    let mut word: Option<String> = None;
    let mut chars = line.trim().chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            ' ' | '\t' => words.extend(word.take()),
            '&' => {
                chars.next_if_eq(&'&')?;
                words.extend(word.take());
                if words.is_empty() {
                    return None;
                }
                words.clear();
            }
            '\'' => {
                let text = word.get_or_insert_default();
                loop {
                    match chars.next()? {
                        '\'' => break,
                        c => text.push(c),
                    }
                }
            }
            '"' => {
                let text = word.get_or_insert_default();
                loop {
                    match chars.next()? {
                        '"' => break,
                        '`' => return None,
                        '\\' => text.push(chars.next()?),
                        '$' if chars.peek() == Some(&'(') => return None,
                        c => text.push(c),
                    }
                }
            }
            '|' | ';' | '<' | '>' | '(' | ')' | '`' | '\\' | '\n' | '\r' | '!' => return None,
            '#' if word.is_none() => return None,
            c => word.get_or_insert_default().push(c),
        }
    }
    words.extend(word);
    (!words.is_empty()).then_some(words)
}
