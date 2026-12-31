// Changing a config file people also write by hand without disturbing the rest
// of it: only the keys whose value changed are written again, and every other
// line, comment and blank line stays as it was. The result is read back and has
// to hold exactly the values asked for, in the same order; a file this can't do
// that for (one using anchors, say) is written out whole instead.
use serde_norway::{Mapping, Value};

/// `text` with `doc`'s values.
pub(crate) fn render(text: &str, doc: &Value) -> Result<String, String> {
    let whole = to_text(doc)?;
    Ok(spliced(text, doc)
        .filter(|out| {
            serde_norway::from_str::<Value>(out)
                .ok()
                .and_then(|back| to_text(&back).ok())
                .is_some_and(|back| back == whole)
        })
        .unwrap_or(whole))
}

fn to_text(value: &Value) -> Result<String, String> {
    serde_norway::to_string(value).map_err(|e| e.to_string())
}

fn spliced(text: &str, doc: &Value) -> Option<String> {
    let old: Value = serde_norway::from_str(text).ok()?;
    splice(text, old.as_mapping()?, doc.as_mapping()?)
}

/// `text`, which holds the block mapping `map`, with the lines of the entry `key`
/// (its comments above left out) changed by `edit`.
pub(crate) fn edit_entry(
    text: &str,
    map: &Mapping,
    key: &str,
    edit: impl FnOnce(&str) -> Option<String>,
) -> Option<String> {
    let (entries, _, tail) = entries(text)?;
    let at = map.keys().position(|k| k.as_str() == Some(key))?;
    if entries.len() != map.len() {
        return None;
    }
    let edited = edit(entries[at].body)?;
    let lines = entries.iter().enumerate().flat_map(|(i, entry)| {
        let body = if i == at { &edited } else { entry.body };
        [entry.lead, body]
    });
    Some(lines.chain([tail]).collect())
}

/// One key of a block mapping: the comments and blank lines above it, then the
/// lines that hold its value.
pub(crate) struct Entry<'a> {
    pub(crate) lead: &'a str,
    pub(crate) body: &'a str,
}

fn splice(text: &str, old: &Mapping, new: &Mapping) -> Option<String> {
    let (entries, indent, tail) = entries(text)?;
    if entries.is_empty() || entries.len() != old.len() {
        return None;
    }
    let eol = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut rest = old.iter().zip(&entries).peekable();
    let mut out = String::with_capacity(text.len());
    for (key, value) in new {
        if !old.contains_key(key) {
            end_line(&mut out, eol);
            out.push_str(&written(key, value, indent, eol)?);
            continue;
        }
        loop {
            let ((was_key, was), entry) = rest.next()?;
            out.push_str(entry.lead);
            if was_key == key {
                out.push_str(&replaced(entry.body, key, was, value, indent, eol)?);
                break;
            }
            if new.contains_key(was_key) {
                return None;
            }
        }
    }
    for ((key, _), entry) in rest {
        if new.contains_key(key) {
            return None;
        }
        out.push_str(entry.lead);
    }
    if !tail.is_empty() {
        end_line(&mut out, eol);
    }
    out.push_str(tail);
    Some(out)
}

fn end_line(out: &mut String, eol: &str) {
    if !out.is_empty() && !out.ends_with('\n') {
        out.push_str(eol);
    }
}

fn replaced(
    body: &str,
    key: &Value,
    was: &Value,
    value: &Value,
    indent: usize,
    eol: &str,
) -> Option<String> {
    if to_text(was).ok()? == to_text(value).ok()? {
        return Some(body.to_string());
    }
    if let (Some(was), Some(value)) = (was.as_mapping(), value.as_mapping()) {
        let first = body.find('\n').map_or(body.len(), |i| i + 1);
        if let Some(inner) = splice(&body[first..], was, value) {
            return Some(format!("{}{inner}", &body[..first]));
        }
    }
    let fresh = written(key, value, indent, eol)?;
    let comment = line_comment(body, key, was).filter(|_| fresh.lines().count() == 1);
    Some(match comment {
        Some(comment) => format!("{}{comment}", fresh.trim_end()),
        None => fresh,
    })
}

/// The comment after a value on a line of its own, with the space before it.
fn line_comment<'a>(body: &'a str, key: &Value, was: &Value) -> Option<&'a str> {
    if body.trim_end().contains('\n') {
        return None;
    }
    let held = Value::Mapping(Mapping::from_iter([(key.clone(), was.clone())]));
    body.match_indices('#').find_map(|(at, _)| {
        let head = body[..at].trim_end();
        let spaced = head.len() < at;
        let same = || serde_norway::from_str::<Value>(head.trim_start()).is_ok_and(|v| v == held);
        (spaced && same()).then(|| &body[head.len()..])
    })
}

fn written(key: &Value, value: &Value, indent: usize, eol: &str) -> Option<String> {
    let text = to_text(&Value::Mapping(Mapping::from_iter([(
        key.clone(),
        value.clone(),
    )])))
    .ok()?;
    let pad = " ".repeat(indent);
    Some(
        text.lines()
            .map(|line| match line {
                "" => eol.to_string(),
                line => format!("{pad}{line}{eol}"),
            })
            .collect(),
    )
}

/// The keys of the block mapping `text` holds, how far it is indented, and what
/// follows its last value.
pub(crate) fn entries(text: &str) -> Option<(Vec<Entry<'_>>, usize, &str)> {
    let mut found: Vec<Entry> = Vec::new();
    let mut indent = None;
    // Where the lines after the last value start, and that value itself.
    let (mut lead, mut body) = (0, 0);
    let mut at = 0;
    for line in text.split_inclusive('\n') {
        let start = at;
        at += line.len();
        let bare = line.trim();
        let depth = line.len() - line.trim_start_matches(' ').len();
        if bare.is_empty() {
            continue;
        }
        if bare.starts_with('#') {
            if indent.is_some_and(|i| depth > i) {
                if let Some(last) = found.last_mut() {
                    last.body = &text[body..at];
                }
                lead = at;
            }
            continue;
        }
        let Some(indent) = indent else {
            let marker = bare == "---" || bare.starts_with("--- ") || bare.starts_with('%');
            if !marker {
                indent = Some(depth);
                body = start;
                found.push(Entry {
                    lead: &text[lead..start],
                    body: &text[start..at],
                });
                lead = at;
            }
            continue;
        };
        if depth < indent || (depth == indent && (bare == "---" || bare == "...")) {
            return None;
        }
        let item = bare == "-" || bare.starts_with("- ") || bare.starts_with([']', '}']);
        if depth > indent || item {
            if let Some(last) = found.last_mut() {
                last.body = &text[body..at];
            }
        } else {
            body = start;
            found.push(Entry {
                lead: &text[lead..start],
                body: &text[start..at],
            });
        }
        lead = at;
    }
    Some((found, indent?, &text[lead..]))
}

#[cfg(test)]
#[path = "yamlsplice_tests.rs"]
mod tests;
