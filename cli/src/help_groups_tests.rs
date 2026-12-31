use super::*;
use std::collections::HashMap;

fn built() -> Command {
    let mut command = crate::command();
    command.build();
    command
}

fn help(command: &mut Command, long: bool) -> String {
    let help = if long {
        command.render_long_help()
    } else {
        command.render_help()
    };
    help.to_string()
}

#[test]
fn every_command_is_in_one_group() {
    let mut seen: HashMap<&str, usize> = HashMap::new();
    for name in GROUPS.iter().flat_map(|(_, names)| names.iter()) {
        *seen.entry(name).or_default() += 1;
    }
    let command = built();
    let mut wrong = Vec::new();
    for name in command
        .get_subcommands()
        .filter(|c| !c.is_hide_set())
        .map(Command::get_name)
    {
        if seen.remove(name) != Some(1) {
            wrong.push(name.to_string());
        }
    }
    assert!(wrong.is_empty(), "in no group, or in two: {wrong:?}");
    assert!(seen.is_empty(), "not a command: {seen:?}");
}

#[test]
fn the_help_starts_with_what_is_used_every_day() {
    for long in [false, true] {
        let text = help(&mut built(), long);
        let mut from = 0;
        for (title, _) in GROUPS {
            let at = text[from..].find(&format!("\n{title}:\n"));
            from += at.unwrap_or_else(|| panic!("{title} is missing or out of order in\n{text}"));
        }
        assert!(text.contains("\nOptions:\n  -h, --help"), "{text}");
        assert!(!text.contains("Commands:"));
    }
    let last = GROUPS.last().unwrap().1;
    for name in ["set-status", "clear-status", "refresh-label", "ask"] {
        assert!(last.contains(&name), "{name}");
    }
}

#[test]
fn the_descriptions_are_claps_own() {
    let command = built();
    assert_eq!(described(&command, "help"), HELP.1);
    assert_eq!(
        described(&command, "automations"),
        "Create, edit, run, pause, and inspect automations [aliases: automation, jobs]"
    );
    assert!(described(&command, "todo").ends_with("[alias: todos]"));
}

#[test]
fn a_description_goes_on_under_its_own_column() {
    let text = listed(&built(), 80);
    let plain: Vec<String> = text
        .lines()
        .map(|line| {
            ["\x1b[1m", "\x1b[4m", "\x1b[0m"]
                .iter()
                .fold(line.to_string(), |l, code| l.replace(code, ""))
        })
        .collect();
    assert!(
        plain.iter().all(|line| line.chars().count() <= 80),
        "{plain:#?}"
    );
    let at = plain
        .iter()
        .position(|line| line.starts_with("  skills "))
        .unwrap();
    let column = plain[at].find("List").unwrap();
    let next = &plain[at + 1];
    assert_eq!(next.len() - next.trim_start().len(), column, "{next}");
}

#[test]
fn no_line_of_any_help_is_cut_or_wider_than_a_page() {
    fn check(command: &mut Command, path: &str) {
        for long in [false, true] {
            for line in help(command, long).lines() {
                let unbroken = line.split_whitespace().map(|w| w.chars().count()).max();
                let fits = line.chars().count() <= WIDEST;
                assert!(
                    fits || line.trim_start().starts_with("Usage:") || unbroken > Some(60),
                    "{path}: {line}"
                );
            }
        }
        for sub in command.get_subcommands_mut() {
            let path = format!("{path} {}", sub.get_name());
            check(sub, &path);
        }
    }
    check(&mut built(), "lpm");
}

#[test]
fn words_are_never_cut() {
    assert_eq!(wrapped("one two three", 8), ["one two", "three"]);
    assert_eq!(wrapped("one two", 0), ["one", "two"]);
    assert!(wrapped("", 10).is_empty());
}
