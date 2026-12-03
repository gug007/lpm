use super::*;

const SPARK: &str = "---\nname: use-spark\ndescription: >-\n  Use the Spark CLI\n  for builds\nmetadata:\n  version: 1.4.2\n  requires:\n    bins:\n      - spark\n---\n\nRun spark.\n";

#[test]
fn converting_keeps_nested_metadata_and_every_other_line() {
    let out = with_mark(SPARK, "use-spark", true);
    assert_eq!(
        out,
        "---\nname: use-spark\ndescription: >-\n  Use the Spark CLI\n  for builds\nmetadata:\n  version: 1.4.2\n  requires:\n    bins:\n      - spark\n  lpm-created: \"true\"\n---\n\nRun spark.\n"
    );
    assert!(parse_doc(&out).created_with_lpm);
}

#[test]
fn converting_back_gives_the_file_it_was() {
    let there = with_mark(SPARK, "use-spark", true);
    assert_eq!(with_mark(&there, "use-spark", false), SPARK);
}

#[test]
fn a_file_without_metadata_gets_a_block_and_loses_it_again() {
    let plain = "---\nname: deploy\ndescription: Ship it\n---\n\nDeploy.\n";
    let marked = with_mark(plain, "deploy", true);
    assert_eq!(marked, "---\nname: deploy\ndescription: Ship it\nmetadata:\n  lpm-created: \"true\"\n---\n\nDeploy.\n");
    assert_eq!(with_mark(&marked, "deploy", false), plain);
}

#[test]
fn a_mark_already_there_is_set_in_its_place() {
    let file = "---\nname: x\ndescription: d\nmetadata:\n    lpm-created: \"false\"\n    owner: me\n---\n\nBody\n";
    let out = with_mark(file, "x", true);
    assert_eq!(out, "---\nname: x\ndescription: d\nmetadata:\n    lpm-created: \"true\"\n    owner: me\n---\n\nBody\n");
}

#[test]
fn windows_line_endings_stay_windows_line_endings() {
    let file =
        "---\r\nname: x\r\ndescription: d\r\nmetadata:\r\n  owner: me\r\n---\r\n\r\nBody\r\n";
    let out = with_mark(file, "x", true);
    assert_eq!(out, "---\r\nname: x\r\ndescription: d\r\nmetadata:\r\n  owner: me\r\n  lpm-created: \"true\"\r\n---\r\n\r\nBody\r\n");
    assert_eq!(with_mark(&out, "x", false), file);
}

#[test]
fn keys_after_the_metadata_block_stay_after_it() {
    let file = "---\nname: x\ndescription: d\nmetadata:\n  owner: me\n\nallowed-tools: Bash\n---\n\nBody\n";
    let out = with_mark(file, "x", true);
    assert_eq!(out, "---\nname: x\ndescription: d\nmetadata:\n  owner: me\n  lpm-created: \"true\"\n\nallowed-tools: Bash\n---\n\nBody\n");
    assert_eq!(with_mark(&out, "x", false), file);
}

#[test]
fn a_file_naming_another_skill_is_written_whole_with_this_name() {
    let file = "---\nname: other\ndescription: d\n---\n\nBody\n";
    let out = with_mark(file, "x", true);
    assert!(out.starts_with("---\nname: x\n"));
    assert!(parse_doc(&out).created_with_lpm);
}

#[test]
fn metadata_on_one_line_is_written_whole() {
    let file = "---\nname: x\ndescription: d\nmetadata: {owner: me}\n---\n\nBody\n";
    let out = with_mark(file, "x", true);
    let doc = parse_doc(&out);
    assert!(doc.created_with_lpm);
    assert_eq!(doc.metadata, vec![("owner".to_string(), "me".to_string())]);
}

#[test]
fn a_file_with_no_frontmatter_gets_one() {
    let out = with_mark("Just a prompt.\n", "x", true);
    assert!(out.starts_with("---\nname: x\n"));
    assert!(parse_doc(&out).created_with_lpm);
}
