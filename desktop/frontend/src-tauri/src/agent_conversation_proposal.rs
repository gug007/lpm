//! What a Claude Code edit will change before it's made: the call waiting for
//! approval, or still running, has its input and no result to read a patch from.
use crate::agent_conversation::{list, str_of};
use crate::agent_conversation_detail::{part, Part, Style};
use serde_json::Value;

/// The diff an edit proposes, or the contents a write will put in place.
pub(crate) fn proposed(name: &str, input: &Value) -> Option<Part> {
    let field = |key: &str| str_of(input, key);
    let edits: Vec<(&str, &str)> = match name {
        "Edit" => vec![(field("old_string"), field("new_string"))],
        "MultiEdit" => list(input, "edits")
            .map(|edit| (str_of(edit, "old_string"), str_of(edit, "new_string")))
            .collect(),
        "Write" => return part("Contents", Style::Code, field("content")),
        _ => return None,
    };
    let file = std::fs::read_to_string(field("file_path")).unwrap_or_default();
    let hunks: Vec<String> = edits
        .iter()
        .filter(|(old, new)| old != new)
        .map(|(old, new)| hunk(&file, old, new))
        .collect();
    part("", Style::Diff, &hunks.join("\n"))
}

/// The unchanged lines a hunk keeps on each side of its change, as Claude Code's
/// own patches do.
const CONTEXT: usize = 3;

/// One edit as a hunk of `file`'s whole lines, numbered where `old` sits in it,
/// with the lines it leaves as they are around what it changes; from line 1 when
/// it can't be found there.
fn hunk(file: &str, old: &str, new: &str) -> String {
    let (line, before, after, above, below) = match file.find(old).filter(|_| !old.is_empty()) {
        Some(at) => {
            let start = file[..at].rfind('\n').map_or(0, |i| i + 1);
            let end = file[at + old.len()..]
                .find('\n')
                .map_or(file.len(), |i| at + old.len() + i);
            let line = file[..at].matches('\n').count() + 1;
            let after = format!("{}{new}{}", &file[start..at], &file[at + old.len()..end]);
            let below = file.get(end + 1..).unwrap_or_default();
            (
                line,
                file[start..end].to_string(),
                after,
                &file[..start],
                below,
            )
        }
        None => (1, old.to_string(), new.to_string(), "", ""),
    };
    let (mut old_lines, mut new_lines) = (lines(&before), lines(&after));
    // A newline that ends the file starts no line of its own.
    if below.is_empty() && old_lines.last() == Some(&"") {
        old_lines.pop();
        if new_lines.last() == Some(&"") {
            new_lines.pop();
        }
    }
    let same = old_lines
        .iter()
        .zip(&new_lines)
        .take_while(|(a, b)| a == b)
        .count();
    let same_end = old_lines[same..]
        .iter()
        .rev()
        .zip(new_lines[same..].iter().rev())
        .take_while(|(a, b)| a == b)
        .count();
    let lead: Vec<&str> = rows(above)
        .into_iter()
        .chain(old_lines[..same].iter().copied())
        .collect();
    let lead = &lead[lead.len().saturating_sub(CONTEXT)..];
    let trail: Vec<&str> = old_lines[old_lines.len() - same_end..]
        .iter()
        .copied()
        .chain(rows(below))
        .take(CONTEXT)
        .collect();
    let removed = &old_lines[same..old_lines.len() - same_end];
    let added = &new_lines[same..new_lines.len() - same_end];
    let body = lead
        .iter()
        .map(|l| format!(" {l}"))
        .chain(removed.iter().map(|l| format!("-{l}")))
        .chain(added.iter().map(|l| format!("+{l}")))
        .chain(trail.iter().map(|l| format!(" {l}")))
        .collect::<Vec<_>>()
        .join("\n");
    let first = line + same - lead.len();
    let kept = lead.len() + trail.len();
    format!(
        "@@ -{first},{} +{first},{} @@\n{body}",
        kept + removed.len(),
        kept + added.len()
    )
}

fn lines(text: &str) -> Vec<&str> {
    if text.is_empty() {
        Vec::new()
    } else {
        text.split('\n').collect()
    }
}

/// The lines of a stretch of a file that ends where a line does.
fn rows(text: &str) -> Vec<&str> {
    let mut rows = lines(text);
    if rows.last() == Some(&"") {
        rows.pop();
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_edit_shows_the_whole_lines_it_changes_where_they_are() {
        let dir = tempfile::TempDir::new().unwrap();
        let path = dir.path().join("deploy.yml");
        std::fs::write(&path, "name: Deploy\njobs:\n  run: npm run build\n").unwrap();
        let input = json!({
            "file_path": path.to_str().unwrap(),
            "old_string": "npm run build",
            "new_string": "npm run build -- --mode=prod\n  env: prod",
        });
        let part = proposed("Edit", &input).unwrap();
        assert_eq!(part.style, Style::Diff);
        assert_eq!(
            part.text,
            "@@ -1,3 +1,4 @@\n name: Deploy\n jobs:\n-  run: npm run build\n+  run: npm run build -- --mode=prod\n+  env: prod"
        );
    }

    #[test]
    fn a_line_added_shows_alone_between_the_lines_it_leaves_alone() {
        let dir = tempfile::TempDir::new().unwrap();
        let path = dir.path().join("cart.py");
        let file = "@dataclass\nclass Line:\n    name: str\n    price: int\n    quantity: int = 1\n\n\ndef subtotal():\n    pass\n";
        std::fs::write(&path, file).unwrap();
        let input = json!({
            "file_path": path.to_str().unwrap(),
            "old_string": "    quantity: int = 1\n",
            "new_string": "    quantity: int = 1\n    note: str = \"\"\n",
        });
        assert_eq!(
            proposed("Edit", &input).unwrap().text,
            "@@ -3,6 +3,7 @@\n     name: str\n     price: int\n     quantity: int = 1\n+    note: str = \"\"\n \n \n def subtotal():"
        );
    }

    #[test]
    fn a_line_added_at_the_end_of_the_file_adds_no_empty_line() {
        let dir = tempfile::TempDir::new().unwrap();
        let path = dir.path().join("list.txt");
        std::fs::write(&path, "one\ntwo\n").unwrap();
        let input = json!({
            "file_path": path.to_str().unwrap(),
            "old_string": "two\n",
            "new_string": "two\nthree\n",
        });
        assert_eq!(
            proposed("Edit", &input).unwrap().text,
            "@@ -1,2 +1,3 @@\n one\n two\n+three"
        );
    }

    #[test]
    fn an_edit_whose_text_is_not_in_the_file_starts_at_line_one() {
        let input = json!({"file_path": "/nowhere/a.ts", "old_string": "a", "new_string": "b"});
        assert_eq!(
            proposed("Edit", &input).unwrap().text,
            "@@ -1,1 +1,1 @@\n-a\n+b"
        );
    }

    #[test]
    fn a_write_shows_what_it_will_hold() {
        let part = proposed("Write", &json!({"content": "hello\n"})).unwrap();
        assert_eq!(
            (part.label.as_str(), part.text.as_str()),
            ("Contents", "hello")
        );
        assert!(proposed("Read", &json!({})).is_none());
    }
}
