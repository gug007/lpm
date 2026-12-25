use super::*;

#[test]
fn a_run_that_couldnt_start_says_why() {
    let note = "Couldn't duplicate the project: No space left on device (os error 28)";
    assert_eq!(of(ERROR, Some(note)).as_deref(), Some(note));
    assert_eq!(of(ERROR, None), None);
    assert_eq!(of(ERROR, Some("  \n")), None);
}

#[test]
fn only_a_failure_gives_a_reason() {
    for result in [COMPLETED, NOTHING_TO_DO, SKIPPED_OVERLAP, CANCELED, RUNNING] {
        assert_eq!(of(result, Some("The check said nothing new.")), None);
    }
}

#[test]
fn an_error_of_several_lines_reads_as_one_short_one() {
    let note =
        "Couldn't duplicate the project:\nfatal: could not create work tree\n\nhint: try again";
    assert_eq!(
        of(ERROR, Some(note)).as_deref(),
        Some("Couldn't duplicate the project: fatal: could not create work tree hint: try again")
    );
    let long = of(ERROR, Some(&"word ".repeat(200))).unwrap();
    assert!(long.chars().count() <= REASON_CHARS + 1 && long.ends_with('…'));
}

#[test]
fn it_keeps_the_home_folder_and_credentials_to_itself() {
    let said = |note: &str| of(ERROR, Some(note)).unwrap();
    assert_eq!(
        said("Couldn't duplicate the project: /Users/dana/code/shop: Permission denied"),
        "Couldn't duplicate the project: ~/code/shop: Permission denied"
    );
    assert_eq!(
        said("The check couldn't run: C:\\Users\\dana\\shop is gone."),
        "The check couldn't run: ~\\shop is gone."
    );
    assert_eq!(
        said("fatal: unable to access 'https://dana:ghp_abc123@github.com/acme/shop.git/'"),
        "fatal: unable to access 'https://github.com/acme/shop.git/'"
    );
    assert!(!said("API_KEY=sk-12345 was refused").contains("sk-12345"));
}
