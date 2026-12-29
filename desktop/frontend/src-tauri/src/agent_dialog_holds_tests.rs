use super::super::parse;
use super::*;

const AGAIN: &str = "Yes, and don't ask again for these commands";
const REPLY: &str = "No, and tell Claude what to do differently";

/// One of Claude's prompts for a command, with `options` and the last one's box open.
fn command(about: &[&str], options: &[&str]) -> Vec<String> {
    let mut rows = vec!["─".repeat(80), " Bash command".into()];
    rows.extend(about.iter().map(|row| format!(" {row}")));
    rows.push("╌".repeat(80));
    rows.push(" Do you want to proceed?".into());
    for (i, label) in options.iter().enumerate() {
        let mark = if i + 1 == options.len() { "❯" } else { " " };
        rows.push(format!(" {mark} {}. {label}", i + 1));
    }
    rows.extend([String::new(), " esc to cancel".into()]);
    rows
}

fn became(rows: &[String], asked: &[String], key: &str, text: &str) -> Holds {
    let (now, asked) = (parse(rows, 80), parse(asked, 80).unwrap());
    assert!(now.is_some());
    holds(now.as_ref(), rows, &asked, key, text)
}

#[test]
fn the_next_command_with_other_answers_never_holds_the_words() {
    let next = ["git push origin main", "Push the branch"];
    for (key, options, others) in [
        ("2", vec!["Yes", REPLY], vec!["Yes", AGAIN, "No"]),
        ("3", vec!["Yes", AGAIN, REPLY], vec!["Yes", "No"]),
    ] {
        let asked = command(&["npm test", "Run the tests"], &options);
        assert_eq!(
            became(&command(&next, &others), &asked, key, "push"),
            Holds::Gone
        );
    }
}

#[test]
fn a_command_whose_first_rows_the_words_push_away_still_holds_them() {
    let about = [
        "npm test \\",
        "--runInBand \\",
        "--coverage",
        "Run the tests",
    ];
    let asked = command(&about, &["Yes", REPLY]);
    let whole = command(&about, &["Yes", "No, use pnpm"]);
    assert_eq!(became(&whole, &asked, "2", "use pnpm"), Holds::Shown);
    assert_eq!(became(&whole[3..], &asked, "2", "use pnpm"), Holds::Shown);
}
