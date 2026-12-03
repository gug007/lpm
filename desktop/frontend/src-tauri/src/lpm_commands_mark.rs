// Converting a skill sets or clears lpm's mark and nothing else. Rebuilding the
// frontmatter from what lpm reads of it would keep only plain metadata values, and a
// skill someone else wrote can carry nested ones (`requires: bins: [...]`), quoted
// or unquoted values and folded descriptions, all of which its own tools read.
use crate::lpm_commands_doc::{parse_doc, Doc, CREATED_KEY};
use serde_norway::Value;

const MARK_LINE: &str = "lpm-created: \"true\"";

/// The file with lpm's mark set to `on` and every other byte as it was. A file this
/// can't edit in place, one whose frontmatter names another skill or keeps its
/// metadata on one line, is written whole as before.
pub(crate) fn with_mark(content: &str, name: &str, on: bool) -> String {
    marked_in_place(content, name, on)
        .filter(|out| parse_doc(out).created_with_lpm == on)
        .unwrap_or_else(|| {
            Doc {
                created_with_lpm: on,
                ..parse_doc(content)
            }
            .to_skill(name)
        })
}

fn marked_in_place(content: &str, name: &str, on: bool) -> Option<String> {
    let (head, _) = crate::aigen::split_frontmatter(content);
    let head = head?;
    let yaml: Value = serde_norway::from_str(head).ok()?;
    if crate::aigen::yaml_str(&yaml, "name") != name {
        return None;
    }
    if !matches!(
        yaml.get("metadata"),
        None | Some(Value::Mapping(_)) | Some(Value::Null)
    ) {
        return None;
    }
    let start = head.as_ptr() as usize - content.as_ptr() as usize;
    let eol = if head.contains("\r\n") { "\r\n" } else { "\n" };
    let edited = edit_head(head, on, eol)?;
    serde_norway::from_str::<Value>(&edited)
        .ok()
        .filter(Value::is_mapping)?;
    Some(format!(
        "{}{edited}{}",
        &content[..start],
        &content[start + head.len()..]
    ))
}

fn is_metadata_key(line: &str) -> bool {
    let rest = line.trim_end().strip_prefix("metadata:");
    rest.is_some_and(|r| r.trim().is_empty() || r.trim_start().starts_with('#'))
}

fn indent_of(line: &str) -> &str {
    &line[..line.len() - line.trim_start_matches([' ', '\t']).len()]
}

fn is_mark(line: &str, indent: &str) -> bool {
    indent_of(line) == indent && line.trim_start().starts_with(&format!("{CREATED_KEY}:"))
}

fn is_blank(line: &str) -> bool {
    line.trim().is_empty()
}

/// The frontmatter's lines with the mark line put in or taken out of its metadata
/// block. None when there is nothing it could change in place.
fn edit_head(head: &str, on: bool, eol: &str) -> Option<String> {
    let mut lines: Vec<String> = head.split_inclusive('\n').map(str::to_string).collect();
    let Some(key) = lines.iter().position(|l| is_metadata_key(l)) else {
        if !on {
            return Some(head.to_string());
        }
        if lines.last().is_some_and(|l| !l.ends_with('\n')) {
            lines.last_mut()?.push_str(eol);
        }
        lines.push(format!("metadata:{eol}"));
        lines.push(format!("  {MARK_LINE}{eol}"));
        return Some(lines.concat());
    };
    let block_end = (key + 1..lines.len())
        .take_while(|&i| is_blank(&lines[i]) || lines[i].starts_with([' ', '\t']))
        .last()
        .map_or(key + 1, |i| i + 1);
    let children = key + 1..block_end;
    let last_child = children.clone().rev().find(|&i| !is_blank(&lines[i]));
    let indent = children
        .clone()
        .find(|&i| !is_blank(&lines[i]))
        .map_or("  ".to_string(), |i| indent_of(&lines[i]).to_string());
    if indent.is_empty() {
        return None;
    }
    let mark = children.clone().find(|&i| is_mark(&lines[i], &indent));
    match (on, mark) {
        (true, Some(i)) => lines[i] = format!("{indent}{MARK_LINE}{}", ending_of(&lines[i], eol)),
        (true, None) => {
            let after = last_child.unwrap_or(key);
            if !lines[after].ends_with('\n') {
                lines[after].push_str(eol);
            }
            lines.insert(after + 1, format!("{indent}{MARK_LINE}{eol}"));
        }
        (false, Some(i)) => {
            lines.remove(i);
            let others = (key + 1..block_end - 1).any(|j| !is_blank(&lines[j]));
            if !others {
                lines.drain(key..block_end - 1);
            }
        }
        (false, None) => {}
    }
    Some(lines.concat())
}

fn ending_of<'a>(line: &str, eol: &'a str) -> &'a str {
    if line.ends_with('\n') {
        eol
    } else {
        ""
    }
}

#[cfg(test)]
#[path = "lpm_commands_mark_tests.rs"]
mod tests;
