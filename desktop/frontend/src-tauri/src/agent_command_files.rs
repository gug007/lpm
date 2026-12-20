//! What a Claude Code command or skill file says about itself: the name it is
//! run by, and its frontmatter read the forgiving way Claude Code reads it.
use std::path::Path;

/// `/name` for a file under a `commands` folder. A subfolder is part of it:
/// `ops/restart.md` runs as `/ops:restart`.
pub(crate) fn command_name(commands_dir: &Path, file: &Path) -> Option<String> {
    let name = file.strip_prefix(commands_dir).ok()?.with_extension("");
    let parts: Option<Vec<&str>> = name.iter().map(|part| part.to_str()).collect();
    parts.map(|parts| parts.join(":"))
}

/// A top-level text field of the frontmatter. Each field is read by itself, and
/// one that isn't text in YAML is taken as written: `argument-hint: [issue]` is
/// a list there, and `argument-hint: [pr] [priority]` or a description with a
/// colon in it isn't YAML at all, which would otherwise lose every field.
pub(crate) fn text(head: &str, key: &str) -> String {
    let Some(block) = block(head, key) else {
        return String::new();
    };
    match parse(block, key) {
        Some(serde_norway::Value::String(s)) => s.trim().to_string(),
        Some(serde_norway::Value::Null) => String::new(),
        _ => block[key.len() + 1..]
            .lines()
            .next()
            .unwrap_or("")
            .trim()
            .to_string(),
    }
}

pub(crate) fn flag(head: &str, key: &str) -> Option<bool> {
    parse(block(head, key)?, key)?.as_bool()
}

fn parse(block: &str, key: &str) -> Option<serde_norway::Value> {
    serde_norway::from_str::<serde_norway::Value>(block)
        .ok()?
        .get(key)
        .cloned()
}

/// `key:` and the indented lines that go on from it.
fn block<'a>(head: &'a str, key: &str) -> Option<&'a str> {
    let opens = |line: &&str| {
        line.strip_prefix(key)
            .is_some_and(|rest| rest.starts_with(':'))
    };
    let before: usize = head
        .split_inclusive('\n')
        .take_while(|line| !opens(line))
        .map(str::len)
        .sum();
    let rest = &head[before..];
    let first = rest.split_inclusive('\n').next()?.len();
    let more: usize = rest[first..]
        .split_inclusive('\n')
        .take_while(|line| line.starts_with([' ', '\t', '\r', '\n']))
        .map(str::len)
        .sum();
    Some(&rest[..first + more])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_subfolder_is_part_of_the_name() {
        let dir = Path::new("/p/.claude/commands");
        let name = |file: &str| command_name(dir, &dir.join(file)).unwrap();
        assert_eq!(name("deploy.md"), "deploy");
        assert_eq!(name("ops/restart.md"), "ops:restart");
        assert_eq!(name("ops/db/v1.2.md"), "ops:db:v1.2");
    }

    #[test]
    fn bracketed_hints_are_kept_as_written() {
        let hint = |line: &str| text(&format!("description: Fix\n{line}\n"), "argument-hint");
        assert_eq!(hint("argument-hint: [issue-number]"), "[issue-number]");
        assert_eq!(
            hint("argument-hint: [pr-number] [priority] [assignee]"),
            "[pr-number] [priority] [assignee]"
        );
        assert_eq!(hint("argument-hint: \"[a] [b]\""), "[a] [b]");
        assert_eq!(hint("argument-hint: <path>\r"), "<path>");
        assert_eq!(hint("argument-hint:"), "");
        assert_eq!(hint("model: opus"), "");
    }

    #[test]
    fn a_field_yaml_cant_read_leaves_the_others_alone() {
        let head =
            "description: Review: short and plain\nargument-hint: [a] [b]\nuser-invocable: false\n";
        assert_eq!(text(head, "description"), "Review: short and plain");
        assert_eq!(flag(head, "user-invocable"), Some(false));
        let folded = "argument-hint: [a] [b]\ndescription: >\n  Two lines\n  in one\nmodel: opus\n";
        assert_eq!(text(folded, "description"), "Two lines in one");
    }
}
