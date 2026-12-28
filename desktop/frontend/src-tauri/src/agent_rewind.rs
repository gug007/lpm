//! Claude Code's `/rewind`, read off its terminal screen: the list of prompts
//! to go back to, then the menu of what to restore. The twin of
//! src/conversation/rewindScreen.ts, which the desktop reads from its own xterm:
//! keep the two in step.
use crate::agent_dialog::NAMED_RULE;
use regex::Regex;
use std::sync::LazyLock;

pub(crate) const RESTORE_BOTH: &str = "Restore code and conversation";
pub(crate) const RESTORE_CHAT: &str = "Restore conversation";

static TITLE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s{1,3}Rewind\s*$").unwrap());
static SELECTED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\s{1,4}❯\s+(\S.*?)\s*$").unwrap());
static OPTION: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\s*(?:❯\s*)?(\d{1,2})\.\s+(\S.*?)\s*$").unwrap());
static INPUT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[❯!]\s+(\S.*?)\s*$").unwrap());
pub(crate) static INPUT_BOX: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[❯›!#]").unwrap());
static RULE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*[─━]{20,}\s*$").unwrap());
static HISTORY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^─+ History \d+/\d+ ─+\s*$").unwrap());
/// How Claude shows an image or a long paste, which the conversation's prompt
/// leaves out or holds whole.
pub(crate) static LABEL: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\[(Pasted text|Image) #\d+[^\]]*\]").unwrap());

const CURRENT: &str = "(current)";
/// The end of a list too long for the screen, "(current)" among what's out of sight.
static MORE_BELOW: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*↓ \d+ more\s*$").unwrap());
static QUOTED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s{1,4}│\s?(.*?)\s*$").unwrap());
static AGE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\(.*\)$").unwrap());

/// The rows under the rewind title, when the screen shows it.
fn under_title(rows: &[String]) -> Option<&[String]> {
    let title = rows.iter().rposition(|row| TITLE.is_match(row))?;
    Some(&rows[title + 1..])
}

/// The list's rows, when the screen shows the list rather than its menu.
pub(crate) fn list(rows: &[String]) -> Option<&[String]> {
    let list = under_title(rows)?;
    list.iter()
        .any(|row| row.trim().ends_with(CURRENT) || MORE_BELOW.is_match(row))
        .then_some(list)
}

/// The prompt the list has selected ("(current)" for none).
pub(crate) fn selected(rows: &[String]) -> Option<String> {
    list(rows)?
        .iter()
        .find_map(|row| SELECTED.captures(row))
        .map(|c| c[1].to_string())
}

/// The key that picks `label` in the menu of what to restore; `None` when the
/// screen doesn't show the menu or the menu doesn't offer it.
pub(crate) fn option(rows: &[String], label: &str) -> Option<String> {
    under_title(rows)?.iter().find_map(|row| {
        let c = OPTION.captures(row)?;
        (&c[2] == label).then(|| c[1].to_string())
    })
}

/// The prompt the menu goes back to before: its first few lines.
pub(crate) fn quote(rows: &[String]) -> Option<String> {
    let mut quoted: Vec<&str> = under_title(rows)?
        .iter()
        .filter_map(|row| Some(QUOTED.captures(row)?.get(1)?.as_str()))
        .collect();
    if quoted.last().is_some_and(|last| AGE.is_match(last)) {
        quoted.pop();
    }
    let quote = quoted.join(" ").trim().to_string();
    (!quote.is_empty()).then_some(quote)
}

pub(crate) fn shows_menu(rows: &[String]) -> bool {
    option(rows, RESTORE_CHAT).is_some()
}

pub(crate) fn shows_rewind(rows: &[String]) -> bool {
    under_title(rows).is_some()
}

/// The input box's rows, between its two rules. The one above them carries the
/// session's name once it has one.
fn input_rows(rows: &[String]) -> Option<&[String]> {
    let mut rules = (0..rows.len())
        .rev()
        .filter(|&i| RULE.is_match(&rows[i]) || NAMED_RULE.is_match(&rows[i]));
    let bottom = rules.next()?;
    Some(&rows[rules.next()? + 1..bottom])
}

pub(crate) fn input_row(rows: &[String]) -> Option<&String> {
    input_rows(rows)?.first()
}

/// Everything the agent's input box holds, wrapped as it's drawn.
pub(crate) fn input_text(rows: &[String]) -> String {
    let held = input_rows(rows).unwrap_or_default().iter().enumerate();
    held.map(|(i, row)| match i {
        0 => INPUT_BOX.replace(row, "").trim().to_string(),
        _ => row.trim().to_string(),
    })
    .collect::<Vec<_>>()
    .join("\n")
}

/// Whether the box shows a prompt from the agent's history, reached with ↑,
/// rather than one written or queued.
pub(crate) fn shows_history(rows: &[String]) -> bool {
    rows.iter().any(|row| HISTORY.is_match(row))
}

/// What the agent's input box holds, the row between its two rules: a rewound
/// prompt comes back there. Prompts above in the transcript look the same.
pub(crate) fn input(rows: &[String]) -> Option<String> {
    INPUT.captures(input_row(rows)?).map(|c| c[1].to_string())
}

/// Whether the agent's input box is up: a panel a command opens takes its place.
pub(crate) fn shows_input(rows: &[String]) -> bool {
    input_row(rows).is_some_and(|row| INPUT_BOX.is_match(row))
}

/// Whether a row of the list shows `prompt`: its first line, cut with "…" when it
/// doesn't fit or more lines follow.
pub(crate) fn shows(row: &str, prompt: &str) -> bool {
    let line = first_line(prompt);
    let shown = bare(row);
    match shown.strip_suffix('…') {
        Some(head) => !head.trim().is_empty() && line.starts_with(head.trim_end()),
        None => !shown.is_empty() && shown == line,
    }
}

/// Whether the menu's quote, wrapped to the screen, can be `prompt`'s: prompts a
/// row cuts to the same words are told apart by the words after.
pub(crate) fn quotes(quote: &str, prompt: &str) -> bool {
    let shown = bare(quote).replace(' ', "");
    let shown = shown.strip_suffix('…').unwrap_or(&shown);
    let line = first_line(prompt).replace(' ', "");
    if shown.is_empty() || line.is_empty() {
        return shown == line;
    }
    shown.starts_with(&line) || line.starts_with(shown)
}

fn first_line(prompt: &str) -> String {
    bare(
        prompt
            .lines()
            .find(|l| !l.trim().is_empty())
            .unwrap_or_default(),
    )
}

/// Whether `row`, the first row of Claude's input box, starts `prompt`: the
/// prompt Claude hands back when it's stopped before it answers.
pub(crate) fn sent(row: &str, prompt: &str) -> bool {
    let row = bare(row);
    !row.is_empty() && bare(prompt).starts_with(&row)
}

/// Whether the chat's prompt `shown` is `sent`: the chat leaves out the marks
/// where images were, and ends one too long to keep whole with "…".
pub(crate) fn same(shown: &str, sent: &str) -> bool {
    let (shown, sent) = (bare(shown), bare(sent));
    match shown.strip_suffix('…') {
        Some(head) => sent == shown || sent.starts_with(head.trim_end()),
        None => shown == sent,
    }
}

fn bare(text: &str) -> String {
    LABEL
        .replace_all(text, " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn screen(text: &str) -> Vec<String> {
        text.lines().map(String::from).collect()
    }

    const LIST: &str = "⏺ ok
▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔
  Rewind

  Restore the code and/or conversation to the point before…

    Fix it
    ⚠ No code restore

  ❯ Rewrite the checkout page so the shipping step and the payment step each get their own ro…
    3 files changed +12 -4

    First line of a prompt…
    No code changes

    (current)

  Enter to continue · Esc to cancel";

    const MENU: &str = "  Rewind

  Restore the conversation to the point before you sent this message:

  │ Bring the search box back

  ❯ 1. Restore code and conversation
    2. Restore conversation
    3. Restore code
    4. Summarize from here
    5. Never mind";

    #[test]
    fn the_list_shows_the_prompt_it_has_selected() {
        let rows = screen(LIST);
        let picked = selected(&rows).unwrap();
        assert!(picked.starts_with("Rewrite the checkout page"));
        assert!(shows(&picked, "Rewrite the checkout page so the shipping step and the payment step each get their own route, keep the cart"));
        assert!(!shows(&picked, "Fix it"));
        assert!(option(&rows, RESTORE_CHAT).is_none());
        let current = LIST
            .replace("  ❯ Rewrite", "    Rewrite")
            .replace("    (current)", "  ❯ (current)");
        assert_eq!(selected(&screen(&current)).as_deref(), Some(CURRENT));
    }

    #[test]
    fn the_menu_offers_each_restore_by_its_number() {
        let rows = screen(MENU);
        assert_eq!(option(&rows, RESTORE_BOTH).as_deref(), Some("1"));
        assert_eq!(option(&rows, RESTORE_CHAT).as_deref(), Some("2"));
        assert!(selected(&rows).is_none());
        let chat_only = "  Rewind\n\n  ❯ 1. Restore conversation\n    2. Never mind";
        assert!(option(&screen(chat_only), RESTORE_BOTH).is_none());
        assert!(shows_menu(&screen(chat_only)));
    }

    #[test]
    fn a_prompt_shows_by_its_first_line() {
        assert!(shows("Fix it", "Fix it"));
        assert!(!shows("Fix it", "Fix it now"));
        assert!(shows(
            "First line of a prompt…",
            "First line of a prompt\nsecond line"
        ));
        assert!(!shows("…", "anything"));
    }

    #[test]
    fn a_prompt_with_pictures_shows_without_their_marks() {
        assert!(shows("[Image #1] Fix the header", "Fix the header"));
        assert!(shows(
            "[Image #1] [Image #2] Fix the header so it…",
            "Fix the header so it fits"
        ));
        assert!(!shows("[Image #1]", "Fix the header"));
    }

    #[test]
    fn a_prompt_handed_back_is_told_by_its_first_row() {
        assert!(sent(
            "[Image #1] Rewrite the checkout pa",
            "Rewrite the checkout page\nkeep the cart"
        ));
        assert!(!sent("Fix it", "Rewrite the checkout page"));
        assert!(!sent("[Image #1]", "Rewrite the checkout page"));
    }

    #[test]
    fn a_rewound_prompt_is_back_in_the_input() {
        let rule = "─".repeat(40);
        let rows = screen(&format!(
            "❯ Fix it\n\n⏺ ok\n{rule}\n❯\u{a0}Bring the search box back\n{rule}\n  rewind-demo · Haiku"
        ));
        assert_eq!(input(&rows).as_deref(), Some("Bring the search box back"));
        assert!(input(&screen(&format!("❯ Fix it\n{rule}\n❯\u{a0}\n{rule}"))).is_none());
        let shell = |typed: &str| input(&screen(&format!("❯ Fix it\n{rule}\n!{typed}\n{rule}")));
        assert_eq!(
            shell("  echo cart ready").as_deref(),
            Some("echo cart ready")
        );
        assert!(shell(" ").is_none());
        assert!(!shows_rewind(&rows));
    }

    #[test]
    fn a_panel_a_command_opens_takes_the_place_of_the_input() {
        let rule = "─".repeat(40);
        assert!(shows_input(&screen(&format!(
            "⏺ ok\n{rule}\n❯\u{a0}\n{rule}"
        ))));
        assert!(shows_input(&screen(&format!("⏺ ok\n{rule}\n! ls\n{rule}"))));
        assert!(!shows_input(&screen(&format!(
            "⏺ ok\n{rule}\n▔▔▔▔\n  Settings  Status   Config   Usage\n\n  Version:  2.1.337"
        ))));
    }

    #[test]
    fn the_suggestion_claude_shows_faint_in_its_empty_input_is_not_typed() {
        let rule = "─".repeat(40);
        let drawn = |input: &str| {
            let output = format!("{rule}\r\n\x1b[39m❯\x1b[39m {input}\r\n{rule}\r\n  storefront");
            crate::agent_dialog::typed_screen_rows(&output, 60, 6)
        };
        assert_eq!(
            input(&drawn("\x1b[2mTry \"how do I log an error?\"\x1b[0m")),
            None
        );
        assert_eq!(input(&drawn("\x1b[2mRun it again\x1b[22m")), None);
        assert_eq!(input(&drawn("/status")).as_deref(), Some("/status"));
        assert_eq!(
            input(&drawn("[Pasted text #1 +30 lines]")).as_deref(),
            Some("[Pasted text #1 +30 lines]")
        );
        let plain = crate::agent_dialog::screen_rows(
            &format!("{rule}\r\n❯ \x1b[2mTry it\x1b[0m\r\n{rule}"),
            60,
            6,
        );
        assert_eq!(input(&plain).as_deref(), Some("Try it"));
    }

    #[test]
    fn the_input_of_a_session_with_a_name_is_read_too() {
        let named = format!(
            "⏺ ok\n{} add-money ─\n❯ Fix it\n{}",
            "─".repeat(30),
            "─".repeat(42)
        );
        assert_eq!(input(&screen(&named)).as_deref(), Some("Fix it"));
    }

    #[test]
    fn a_list_whose_end_is_out_of_sight_is_still_the_list() {
        let rows = screen(&LIST.replace("    (current)", "    ↓ 4 more"));
        assert!(list(&rows).is_some());
        assert_eq!(selected(&rows), selected(&screen(LIST)));
    }

    #[test]
    fn the_menu_quotes_the_prompt_it_goes_back_to_before() {
        let menu = screen(
            "  Rewind

  Restore to the point before you sent this message:

  │ Reply with one word and nothing else, please, no
  │ tools at all for this: the word is banana…
  │ (41m ago)

  ❯ 1. Restore conversation
    2. Never mind",
        );
        let quoted = quote(&menu).unwrap();
        let say = |word: &str| {
            format!("Reply with one word and nothing else, please, no tools at all for this: the word is {word}")
        };
        assert!(quotes(&quoted, &say("banana, then stop")));
        assert!(!quotes(&quoted, &say("cherry")));
        assert!(quotes("Fix it please", "Fix it\nnow"));
        assert!(!quotes("Fix it", "[Image #1]"));
    }

    #[test]
    fn a_prompt_in_the_chat_is_the_one_sent_whatever_it_leaves_out() {
        assert!(same("what is this", "[Image #1] what is this"));
        assert!(same("Fix the  typo", "Fix the\ntypo"));
        assert!(same("A very long…", "A very long prompt"));
        assert!(!same("Fix the typo", "Fix the typo in the cart"));
        assert!(sent("Fix the", "Fix the typo"));
        assert!(!sent("", "Fix the typo"));
    }
}
