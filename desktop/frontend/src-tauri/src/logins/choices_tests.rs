use super::*;
use crate::logins::{Code, Login, Rule};

fn login(id: &str) -> Login {
    Login {
        id: id.into(),
        site: "linear.app".into(),
        asks: vec![],
        username: id.into(),
        rule: Rule::Ask,
        code: Code::None,
        owner: String::new(),
        with: vec![],
        saved: 0,
        item: String::new(),
    }
}

fn of(ids: &[&str], used: &[(&str, i64)]) -> Choices {
    Choices {
        all: ids
            .iter()
            .map(|id| Found {
                login: login(id),
                shared: false,
                owner: "shop".into(),
            })
            .collect(),
        used: used.iter().map(|(id, at)| (id.to_string(), *at)).collect(),
    }
}

fn first(choices: &Choices) -> Option<&str> {
    choices.first().map(|f| f.login.id.as_str())
}

#[test]
fn starts_on_the_account_used_last_else_the_first() {
    assert_eq!(first(&of(&[], &[])), None);
    assert_eq!(first(&of(&["dev", "qa"], &[])), Some("dev"));
    let used = of(&["dev", "qa"], &[("dev", 5), ("qa", 9)]);
    assert_eq!(first(&used), Some("qa"));
    let removed = of(&["dev", "qa"], &[("gone", 12)]);
    assert_eq!(first(&removed), Some("dev"), "a login removed since");
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn lists_the_projects_own_first_and_remembers_the_last_used() {
    let dir = std::env::temp_dir().join(format!("lpm-choices-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    let mut elsewhere = login("elsewhere");
    elsewhere.site = "github.com".into();
    own("shop")
        .write_logins(vec![login("dev"), login("qa"), elsewhere])
        .unwrap();
    let mut theirs = login("theirs");
    theirs.owner = "docs".into();
    theirs.with = vec!["shop".into()];
    let mut not_ours = theirs.clone();
    (not_ours.id, not_ours.with) = ("not-ours".into(), vec!["api".into()]);
    shared().write_logins(vec![theirs, not_ours]).unwrap();

    let ids = || -> Vec<String> {
        let all = choices("shop", "linear.app").all;
        all.into_iter().map(|f| f.login.id).collect()
    };
    assert_eq!(ids(), ["dev", "qa", "theirs"]);
    assert_eq!(first(&choices("shop", "linear.app")), Some("dev"));
    note_used("shop", "linear.app", "theirs");
    assert_eq!(first(&choices("shop", "linear.app")), Some("theirs"));
    assert_eq!(first(&choices("docs", "linear.app")), Some("theirs"));
    assert!(
        choices("docs", "linear.app").used.is_empty(),
        "its own memory"
    );
    let _ = std::fs::remove_dir_all(&dir);
}
