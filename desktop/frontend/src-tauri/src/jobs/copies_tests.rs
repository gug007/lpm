use super::*;

fn names(all: &[&str]) -> Vec<String> {
    all.iter().map(|n| n.to_string()).collect()
}

#[test]
fn one_copy_with_unsaved_work_stops_the_removal_of_all() {
    let copies = names(&["web-1", "web-2", "web-3", "web-4", "web-5", "web-6"]);
    let copies: Vec<&String> = copies.iter().collect();
    let holds = |copy: &str| {
        matches!(copy, "web-2" | "web-6").then(|| format!("{copy} has 1 untracked file"))
    };
    assert_eq!(
        refusal(&copies, holds).unwrap_err(),
        "Nothing was removed: web-2 has 1 untracked file; web-6 has 1 untracked file. \
         Save that work first, or delete the copy itself."
    );
    assert!(refusal(&copies, |_| None).is_ok());
    assert!(refusal(&[], holds).is_ok());
}

#[test]
fn asking_for_the_copies_never_skips_the_check() {
    assert!(Copies::asked(true) == Copies::Go);
    assert!(!Copies::asked(false).go());
    assert!(Copies::Go.go() && Copies::GoAnyway.go());
}
