//! What the history search takes: every word typed has to be in a message, its
//! project's name or its tab's, in any order. Words in quotes are one phrase.
use rusqlite::types::Value as SqlValue;

fn is_quote(c: char) -> bool {
    matches!(c, '"' | '“' | '”')
}

/// The words of `search`, a quoted phrase as one of them. A quote still open is
/// a phrase being typed; one inside a word is part of it.
pub(crate) fn terms(search: &str) -> Vec<String> {
    let mut terms = Vec::new();
    let mut rest = search.trim_start();
    while let Some(first) = rest.chars().next() {
        let (term, after) = if is_quote(first) {
            let inside = &rest[first.len_utf8()..];
            match inside.char_indices().find(|(_, c)| is_quote(*c)) {
                Some((end, quote)) => (&inside[..end], &inside[end + quote.len_utf8()..]),
                None => (inside, ""),
            }
        } else {
            let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
            rest.split_at(end)
        };
        let term = term.trim();
        if !term.is_empty() {
            terms.push(term.to_string());
        }
        rest = after.trim_start();
    }
    terms
}

// Escape LIKE wildcards so a literal % or _ in the query matches itself.
fn escape_like(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

/// The conditions on `table`, a name `message_history` goes by in the query.
/// Pushes their bind params.
pub(crate) fn clause(terms: &[String], table: &str, args: &mut Vec<SqlValue>) -> String {
    let mut sql = String::new();
    for term in terms {
        let like = format!("%{}%", escape_like(term));
        sql.push_str(&format!(
            " AND ({table}.text LIKE ? ESCAPE '\\' OR {table}.project_name LIKE ? ESCAPE '\\' \
             OR {table}.terminal_label LIKE ? ESCAPE '\\')"
        ));
        args.extend([like.clone().into(), like.clone().into(), like.into()]);
    }
    sql
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_each_word_and_a_quoted_phrase_as_one() {
        assert_eq!(terms("  webhook  retry "), ["webhook", "retry"]);
        assert_eq!(
            terms("fix \"the pricing page\" web"),
            ["fix", "the pricing page", "web"]
        );
        assert_eq!(terms("“the pricing page”"), ["the pricing page"]);
        assert_eq!(terms("\"still typing it"), ["still typing it"]);
        assert_eq!(terms("a 5\" screen"), ["a", "5\"", "screen"]);
        assert!(terms(" \" \"\" ").is_empty());
    }
}
