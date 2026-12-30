use super::*;
use crate::agent_conversation::Body;

fn prompt(id: &str, text: &str, at: i64) -> Item {
    Item {
        id: id.into(),
        at: Some(at),
        body: Body::asked(text, 0),
    }
}

fn mark(text: &str, via: Via, at: i64) -> Mark {
    Mark {
        session: String::new(),
        words: words(text),
        via,
        name: None,
        at,
        took: None,
    }
}

fn origins(items: &[Item]) -> Vec<Option<Via>> {
    items
        .iter()
        .map(|item| match &item.body {
            Body::Prompt { origin, .. } => origin.as_ref().map(|o| o.via),
            _ => None,
        })
        .collect()
}

#[test]
fn words_skip_spacing_and_attached_pictures() {
    assert_eq!(words("fix  the\r\nheader"), words("fix the header"));
    assert_eq!(
        words("look at /Users/me/Desktop/shot.png please"),
        words("look at [Image #1] please")
    );
    assert_ne!(words("fix the header"), words("fix the footer"));
}

#[test]
fn a_note_marks_the_first_prompt_after_it_with_its_words() {
    let mut items = vec![
        prompt("a", "continue", 1_000),
        prompt("b", "something else", 60_000),
        prompt("c", "continue", 61_000),
        prompt("d", "continue", 120_000),
    ];
    mark_prompts(&[mark("continue", Via::Phone, 59_000)], &mut items);
    assert_eq!(origins(&items), vec![None, None, Some(Via::Phone), None]);
}

#[test]
fn two_notes_of_the_same_words_mark_two_prompts() {
    let mut items = vec![prompt("a", "go on", 10_000), prompt("b", "go on", 11_000)];
    let marks = [
        mark("go on", Via::Later, 9_000),
        mark("go on", Via::Later, 9_500),
    ];
    mark_prompts(&marks, &mut items);
    assert_eq!(origins(&items), vec![Some(Via::Later), Some(Via::Later)]);
}

#[test]
fn a_prompt_long_after_its_note_is_someone_elses() {
    let mut items = vec![prompt("a", "run the checks", 3 * 3600 * 1000)];
    mark_prompts(&[mark("run the checks", Via::Automation, 0)], &mut items);
    assert_eq!(origins(&items), vec![None]);
}

#[test]
fn the_origin_goes_out_with_the_prompt() {
    let mut items = vec![prompt("a", "ship it", 5_000)];
    let mut noted = mark("ship it", Via::Automation, 4_000);
    noted.name = Some("nightly".into());
    mark_prompts(&[noted], &mut items);
    assert_eq!(
        serde_json::to_value(&items[0]).unwrap()["origin"],
        serde_json::json!({ "via": "automation", "name": "nightly" })
    );
}

#[test]
fn a_phone_prompt_is_a_paste_then_return_on_its_own() {
    assert_eq!(phone_prompt("t1", "\x1b[200~Fix the build\x1b[201~"), None);
    assert_eq!(phone_prompt("t2", "\r"), None);
    assert_eq!(phone_prompt("t1", "\r").as_deref(), Some("Fix the build"));
    assert_eq!(phone_prompt("t1", "\r"), None);
    assert_eq!(phone_prompt("t1", "ship it\r").as_deref(), Some("ship it"));
    assert_eq!(phone_prompt("t1", "y\r"), None);
    assert_eq!(phone_prompt("t1", "\x1b[A\r"), None);
    assert_eq!(phone_prompt("t1", "\0abcd"), None);
}

#[test]
fn a_phone_prompt_sent_with_control_return_is_one_too() {
    assert_eq!(phone_prompt("t3", crate::remote::SEND_NOW), None);
    assert_eq!(phone_prompt("t3", "\x1b[200~Use pnpm\x1b[201~"), None);
    assert_eq!(
        phone_prompt("t3", crate::remote::SEND_NOW).as_deref(),
        Some("Use pnpm")
    );
    assert_eq!(phone_prompt("t3", crate::remote::SEND_NOW), None);
}

#[test]
fn a_mark_that_took_a_prompt_marks_only_that_one() {
    let mut first = vec![prompt("a", "add a discount", 10_000)];
    let noted = mark("add a discount", Via::Phone, 9_000);
    assert_eq!(
        mark_prompts(&[noted.clone()], &mut first),
        vec![(0, 10_000)]
    );

    let took = Mark {
        took: Some(10_000),
        ..noted
    };
    let mut rewound = vec![prompt("b", "add a discount", 600_000)];
    assert!(mark_prompts(&[took.clone()], &mut rewound).is_empty());
    assert_eq!(origins(&rewound), vec![None]);

    let mut read_again = vec![
        prompt("a", "add a discount", 10_000),
        prompt("b", "add a discount", 600_000),
    ];
    assert!(mark_prompts(&[took], &mut read_again).is_empty());
    assert_eq!(origins(&read_again), vec![Some(Via::Phone), None]);
}

#[test]
fn a_mark_with_its_prompt_claims_it_before_an_older_one() {
    let mut items = vec![prompt("a", "go on", 60_000)];
    let older = mark("go on", Via::Later, 1_000);
    let owner = Mark {
        took: Some(60_000),
        ..mark("go on", Via::Phone, 59_000)
    };
    mark_prompts(&[older, owner], &mut items);
    assert_eq!(origins(&items), vec![Some(Via::Phone)]);
}
