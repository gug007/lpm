use super::*;

#[test]
fn a_release_checks_out_its_tag() {
    assert_eq!(source_ref("0.7.96"), "v0.7.96");
    assert_eq!(source_ref("v1.2.3"), "v1.2.3");
}

#[test]
fn a_build_that_isnt_a_release_checks_out_main() {
    assert_eq!(source_ref("dev"), "main");
    assert_eq!(source_ref("0.0.0"), "main");
    assert_eq!(source_ref(""), "main");
    assert_eq!(source_ref("1.2"), "main");
    assert_eq!(source_ref("1.2.3-beta"), "main");
}

#[test]
fn chat_ids_are_folder_and_branch_safe() {
    assert!(valid_chat_id("3f2a9c1e-77aa-4b1e-9d1f-0a1b2c3d4e5f"));
    assert!(!valid_chat_id(""));
    assert!(!valid_chat_id("../etc"));
    assert!(!valid_chat_id("a/b"));
    assert!(!valid_chat_id(&"a".repeat(65)));
}
