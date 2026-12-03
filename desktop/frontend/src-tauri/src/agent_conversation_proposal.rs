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

/// One edit as whole lines of `file`, numbered where `old` sits in it; from line 1
/// when it can't be found there.
fn hunk(file: &str, old: &str, new: &str) -> String {
    let (line, before, after) = match file.find(old).filter(|_| !old.is_empty()) {
        Some(at) => {
            let start = file[..at].rfind('\n').map_or(0, |i| i + 1);
            let end = file[at + old.len()..]
                .find('\n')
                .map_or(file.len(), |i| at + old.len() + i);
            let line = file[..at].matches('\n').count() + 1;
            let after = format!("{}{new}{}", &file[start..at], &file[at + old.len()..end]);
            (line, file[start..end].to_string(), after)
        }
        None => (1, old.to_string(), new.to_string()),
    };
    let old_lines: Vec<&str> = lines(&before);
    let new_lines: Vec<&str> = lines(&after);
    let body = old_lines
        .iter()
        .map(|l| format!("-{l}"))
        .chain(new_lines.iter().map(|l| format!("+{l}")))
        .collect::<Vec<_>>()
        .join("\n");
    format!(
        "@@ -{line},{} +{line},{} @@\n{body}",
        old_lines.len(),
        new_lines.len()
    )
}

fn lines(text: &str) -> Vec<&str> {
    if text.is_empty() {
        Vec::new()
    } else {
        text.split('\n').collect()
    }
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
            "@@ -3,1 +3,2 @@\n-  run: npm run build\n+  run: npm run build -- --mode=prod\n+  env: prod"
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
