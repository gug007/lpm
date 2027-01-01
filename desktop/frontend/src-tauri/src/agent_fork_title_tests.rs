use super::*;

const SINCE: i64 = 1_000;

fn prompt(at: i64, text: &str) -> Item {
    Item {
        id: at.to_string(),
        at: Some(at),
        body: Body::asked(text, 0),
    }
}

fn named(asked: &[(i64, &str)]) -> Option<String> {
    let items: Vec<Item> = asked.iter().map(|(at, text)| prompt(*at, text)).collect();
    first_asked(&items, SINCE)
}

#[test]
fn a_fork_is_named_after_the_first_thing_asked_in_it() {
    let before = (900, "Update the API reference");
    assert_eq!(named(&[before]), None);
    assert_eq!(
        named(&[
            before,
            (1_100, "Use shorter examples"),
            (1_200, "And links")
        ])
        .as_deref(),
        Some("Use shorter examples")
    );
}

#[test]
fn a_slash_command_does_not_name_it() {
    let asked = [(1_100, "/compact"), (1_200, "/review the docs")];
    assert_eq!(named(&asked), None);
    let then = [asked[0], (1_300, "One page per endpoint.")];
    assert_eq!(named(&then).as_deref(), Some("One page per endpoint"));
    assert_eq!(
        named(&[(1_100, "/tmp/a.log says it failed")]).as_deref(),
        Some("/tmp/a.log says it failed")
    );
}

#[test]
fn a_long_prompt_is_cut_to_its_first_words() {
    assert_eq!(
        name("Use shorter examples. Three lines each, and no comments").as_deref(),
        Some("Use shorter examples")
    );
    assert_eq!(
        name("Move every endpoint to a page of its own and link them from the index").as_deref(),
        Some("Move every endpoint to a page of its own…")
    );
}

#[test]
fn a_quote_and_a_picture_say_nothing_of_what_is_asked() {
    assert_eq!(
        name("> The guide has 41 pages.\n> Done.\n\nWhich one is longest?").as_deref(),
        Some("Which one is longest?")
    );
    assert_eq!(
        name("[Image #1] Match this layout").as_deref(),
        Some("Match this layout")
    );
    assert_eq!(name("[Image #1]"), None);
}
