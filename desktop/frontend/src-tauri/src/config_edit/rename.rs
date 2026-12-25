// An entry renamed from the phone stays where it is in its file, with the
// comments above and inside it, as the desktop's renameEntry (yamlSync.ts)
// leaves one.
use super::Layer;
use serde_norway::{Mapping, Value};
use std::borrow::Cow;

/// An entry of the mapping `section` that got a new name.
pub(super) struct Renamed {
    section: &'static str,
    from: String,
    to: String,
}

impl Layer {
    /// Renames the entry `from` of `section`, in place of any other called `to`.
    /// Returns whether there was one.
    pub(super) fn rename(&mut self, section: &'static str, from: &str, to: &str) -> bool {
        if !rename_in(&mut self.doc, section, from, to) {
            return false;
        }
        self.renamed = Some(Renamed {
            section,
            from: from.to_string(),
            to: to.to_string(),
        });
        self.changed = true;
        true
    }

    /// The file's `text` with the entry this layer renamed already called by its
    /// new name, so writing the rest finds it where it was.
    pub(super) fn with_new_name<'a>(&self, text: &'a str) -> Cow<'a, str> {
        self.renamed
            .as_ref()
            .and_then(|r| in_text(text, r))
            .map_or(Cow::Borrowed(text), Cow::Owned)
    }
}

fn rename_in(doc: &mut Value, section: &str, from: &str, to: &str) -> bool {
    let Some(rows) = doc.get_mut(section).and_then(Value::as_mapping_mut) else {
        return false;
    };
    if !rows.contains_key(from) {
        return false;
    }
    *rows = std::mem::take(rows)
        .into_iter()
        .filter(|(key, _)| key.as_str() != Some(to))
        .map(|(key, value)| match key.as_str() {
            Some(name) if name == from => (Value::from(to), value),
            _ => (key, value),
        })
        .collect::<Mapping>();
    true
}

/// `None` when the name can't be changed alone, as in a section on one line.
fn in_text(text: &str, Renamed { section, from, to }: &Renamed) -> Option<String> {
    let mut doc: Value = serde_norway::from_str(text).ok()?;
    let out = crate::yamlsplice::edit_entry(text, doc.as_mapping()?, section, |body| {
        let (head, rows) = body.split_at(body.find('\n')? + 1);
        let named = doc.get(section)?.as_mapping()?;
        let rows = crate::yamlsplice::edit_entry(rows, named, from, |row| called(row, from, to))?;
        Some(format!("{head}{rows}"))
    })?;
    rename_in(&mut doc, section, from, to);
    let same = serde_norway::from_str::<Value>(&out).ok()? == doc;
    same.then_some(out)
}

/// The entry `row` called `to`, quoted as `from` was.
fn called(row: &str, from: &str, to: &str) -> Option<String> {
    let indent = row.len() - row.trim_start_matches(' ').len();
    let colon = row.match_indices(':').map(|(at, _)| at).find(|&at| {
        let ends = row[at + 1..].starts_with(char::is_whitespace);
        let key = || serde_norway::from_str::<Value>(&row[indent..at]).ok();
        ends && key().is_some_and(|key| key.as_str() == Some(from))
    })?;
    let name = match row[indent..].chars().next()? {
        '"' => serde_json::to_string(to).ok()?,
        '\'' => format!("'{}'", to.replace('\'', "''")),
        _ => serde_norway::to_string(to).ok()?.trim_end().to_string(),
    };
    Some(format!("{}{name}{}", &row[..indent], &row[colon..]))
}

#[cfg(test)]
#[path = "rename_tests.rs"]
mod tests;
