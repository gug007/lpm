// Changing a JSON file another program owns and rewrites (Claude Code's
// `.claude.json`, a project's `.mcp.json`) without disturbing it: only the
// members being changed are rewritten, every other value goes back exactly as
// it was read, in the user's key order and the file's own indentation, and the
// result is checked to differ from the original by those members alone. The
// file is replaced only if nobody wrote it since it was read.
use serde::de::{Deserialize, Deserializer, MapAccess, Visitor};
use serde_json::value::RawValue;
use serde_json::Value;
use std::borrow::Cow;
use std::fmt;

/// A JSON object's members in file order, each value as its original text,
/// borrowed from the file until it is replaced.
pub(crate) struct Ordered<'a>(Vec<(String, Cow<'a, str>)>);

impl<'a> Ordered<'a> {
    pub(crate) fn parse(text: &'a str) -> Result<Self, String> {
        serde_json::from_str(text).map_err(|e| json_error(&e))
    }

    /// A member's original text; None once it has been replaced.
    pub(crate) fn raw(&self, key: &str) -> Option<&'a str> {
        match self.0.iter().find(|(k, _)| k == key)?.1 {
            Cow::Borrowed(text) => Some(text),
            Cow::Owned(_) => None,
        }
    }

    pub(crate) fn set(&mut self, key: &str, value: String) {
        match self.0.iter_mut().find(|(k, _)| k == key) {
            Some((_, v)) => *v = Cow::Owned(value),
            None => self.0.push((key.to_string(), Cow::Owned(value))),
        }
    }

    pub(crate) fn remove(&mut self, key: &str) {
        self.0.retain(|(k, _)| k != key);
    }

    /// The object as `JSON.stringify(_, null, 2)` writes it at nesting `depth`.
    pub(crate) fn text(&self, depth: usize) -> String {
        self.text_in(depth, "  ")
    }

    /// The object at nesting `depth`, each level indented by `unit`.
    pub(crate) fn text_in(&self, depth: usize, unit: &str) -> String {
        if self.0.is_empty() {
            return "{}".into();
        }
        let inner = unit.repeat(depth + 1);
        let members: Vec<String> = self
            .0
            .iter()
            .map(|(k, v)| format!("{inner}{}: {v}", Value::String(k.clone())))
            .collect();
        format!("{{\n{}\n{}}}", members.join(",\n"), unit.repeat(depth))
    }
}

impl<'de> Deserialize<'de> for Ordered<'de> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct Members;
        impl<'de> Visitor<'de> for Members {
            type Value = Ordered<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("a JSON object")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Ordered<'de>, A::Error> {
                let mut members = Vec::new();
                while let Some((k, v)) = map.next_entry::<String, &'de RawValue>()? {
                    members.push((k, Cow::Borrowed(v.get())));
                }
                Ok(Ordered(members))
            }
        }
        d.deserialize_map(Members)
    }
}

/// What went wrong reading JSON, never quoting the file: serde's own message
/// can carry a value from it, and these files hold API keys.
pub(crate) fn json_error(e: &serde_json::Error) -> String {
    use serde_json::error::Category;
    match e.classify() {
        Category::Syntax | Category::Eof => format!(
            "isn't plain JSON (line {}, column {}); a file with comments is left alone",
            e.line(),
            e.column()
        ),
        Category::Data => "isn't laid out as expected".into(),
        Category::Io => "couldn't be read".into(),
    }
}

/// A value to write. serde_json's objects keep their keys sorted, so one whose
/// member order matters (a definition, a list of variables) is `Object`.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Json {
    Plain(Value),
    Object(Vec<(String, Json)>),
}

impl Json {
    pub(crate) fn to_value(&self) -> Value {
        match self {
            Json::Plain(v) => v.clone(),
            Json::Object(members) => Value::Object(
                members
                    .iter()
                    .map(|(k, v)| (k.clone(), v.to_value()))
                    .collect(),
            ),
        }
    }

    fn text(&self, depth: usize, unit: &str) -> String {
        match self {
            Json::Plain(v) => value_text(v, depth, unit),
            Json::Object(members) if members.is_empty() => "{}".into(),
            Json::Object(members) => {
                let inner = unit.repeat(depth + 1);
                let lines: Vec<String> = members
                    .iter()
                    .map(|(k, v)| {
                        format!(
                            "{inner}{}: {}",
                            Value::String(k.clone()),
                            v.text(depth + 1, unit)
                        )
                    })
                    .collect();
                format!("{{\n{}\n{}}}", lines.join(",\n"), unit.repeat(depth))
            }
        }
    }
}

impl Json {
    /// As `JSON.stringify(_, null, 2)` writes it.
    pub(crate) fn pretty(&self) -> String {
        self.text(0, "  ")
    }
}

impl From<Value> for Json {
    fn from(v: Value) -> Self {
        Json::Plain(v)
    }
}

/// One change: the value to put at `path` (object keys from the top), or None
/// to take that member away.
#[derive(Clone)]
pub(crate) struct Edit {
    pub path: Vec<String>,
    pub value: Option<Json>,
}

impl Edit {
    pub(crate) fn set(path: &[&str], value: impl Into<Json>) -> Self {
        Edit {
            path: path.iter().map(|s| s.to_string()).collect(),
            value: Some(value.into()),
        }
    }

    #[cfg(test)]
    pub(crate) fn remove(path: &[&str]) -> Self {
        Edit {
            path: path.iter().map(|s| s.to_string()).collect(),
            value: None,
        }
    }
}

/// `text` with `edits` made, or None when they change nothing. Objects on the
/// way to a member are created as needed.
pub(crate) fn splice(text: &str, edits: &[Edit]) -> Result<Option<String>, String> {
    if edits.iter().any(|e| e.path.is_empty()) {
        return Err("an edit names no member".into());
    }
    let before: Value = serde_json::from_str(text).map_err(|e| json_error(&e))?;
    if !before.is_object() {
        return Err("isn't a JSON object".into());
    }
    let mut expected = before.clone();
    for edit in edits {
        let value = edit.value.as_ref().map(Json::to_value);
        apply_value(&mut expected, &edit.path, value.as_ref())?;
    }
    if expected == before {
        return Ok(None);
    }
    let unit = indent_unit(text);
    let refs: Vec<(&[String], Option<&Json>)> = edits
        .iter()
        .map(|e| (e.path.as_slice(), e.value.as_ref()))
        .collect();
    let mut next = splice_object(text, &refs, 0, &unit)?;
    if text.ends_with('\n') {
        next.push('\n');
    }
    let got: Value = serde_json::from_str(&next).map_err(|e| json_error(&e))?;
    if got != expected {
        return Err("the rewrite would change more than it should".into());
    }
    Ok(Some(next))
}

fn apply_value(root: &mut Value, path: &[String], value: Option<&Value>) -> Result<(), String> {
    let (last, parents) = path.split_last().expect("checked non-empty");
    let mut at = root;
    for key in parents {
        let Value::Object(map) = at else {
            return Err(format!("{key} sits inside something that isn't an object"));
        };
        if value.is_none() && !map.contains_key(key) {
            return Ok(());
        }
        at = map
            .entry(key.clone())
            .or_insert_with(|| Value::Object(Default::default()));
    }
    let Value::Object(map) = at else {
        return Err(format!("{last} sits inside something that isn't an object"));
    };
    match value {
        Some(v) => {
            map.insert(last.clone(), v.clone());
        }
        None => {
            map.remove(last);
        }
    }
    Ok(())
}

fn splice_object(
    raw: &str,
    edits: &[(&[String], Option<&Json>)],
    depth: usize,
    unit: &str,
) -> Result<String, String> {
    let mut obj = Ordered::parse(raw)?;
    let mut keys: Vec<&String> = Vec::new();
    for (path, _) in edits {
        if !keys.contains(&&path[0]) {
            keys.push(&path[0]);
        }
    }
    for key in keys {
        let mine: Vec<(&[String], Option<&Json>)> = edits
            .iter()
            .filter(|(p, _)| &p[0] == key)
            .map(|(p, v)| (&p[1..], *v))
            .collect();
        let direct = mine.iter().filter(|(rest, _)| rest.is_empty()).count();
        if direct > 0 && direct < mine.len() {
            return Err(format!("{key} is both replaced and changed inside"));
        }
        if direct > 0 {
            match mine.last().and_then(|(_, v)| *v) {
                Some(v) => obj.set(key, v.text(depth + 1, unit)),
                None => obj.remove(key),
            }
            continue;
        }
        let inner = match obj.raw(key) {
            Some(raw) => splice_object(raw, &mine, depth + 1, unit)?,
            None if mine.iter().all(|(_, v)| v.is_none()) => continue,
            None => splice_object("{}", &mine, depth + 1, unit)?,
        };
        obj.set(key, inner);
    }
    Ok(obj.text_in(depth, unit))
}

/// `v` written the way the file around it is, starting at nesting `depth`.
pub(crate) fn value_text(v: &Value, depth: usize, unit: &str) -> String {
    use serde::Serialize;
    let mut out = Vec::new();
    let fmt = serde_json::ser::PrettyFormatter::with_indent(unit.as_bytes());
    let mut ser = serde_json::Serializer::with_formatter(&mut out, fmt);
    if v.serialize(&mut ser).is_err() {
        return v.to_string();
    }
    let text = String::from_utf8(out).unwrap_or_else(|_| v.to_string());
    text.replace('\n', &format!("\n{}", unit.repeat(depth)))
}

/// The indentation one level of `text` uses: its first indented line's, else
/// two spaces, as Claude Code writes.
pub(crate) fn indent_unit(text: &str) -> String {
    for line in text.lines().skip(1) {
        let lead: String = line
            .chars()
            .take_while(|c| *c == ' ' || *c == '\t')
            .collect();
        if lead.starts_with('\t') {
            return "\t".into();
        }
        if !lead.is_empty() && line.len() > lead.len() {
            return lead;
        }
    }
    "  ".into()
}

#[path = "jsonsplice_file.rs"]
mod file;
pub(crate) use file::{edit_file, write_if_unchanged, Missing};

#[cfg(test)]
#[path = "jsonsplice_tests.rs"]
mod tests;
