use super::*;

fn release(tag: &str, created_at: &str) -> Release {
    Release {
        tag_name: tag.into(),
        created_at: created_at.into(),
        draft: false,
        prerelease: false,
        assets: Vec::new(),
    }
}

fn comment(author_association: &str, body: &str) -> Comment {
    Comment {
        body: body.into(),
        author_association: author_association.into(),
    }
}

fn releases() -> Vec<Release> {
    let mut draft = release("v0.7.97", "2026-12-19T09:00:00Z");
    draft.draft = true;
    vec![
        draft,
        release("v0.7.96", "2026-12-18T13:41:23Z"),
        release("v0.7.95", "2026-12-18T07:50:00Z"),
        release("v0.7.89", "2026-12-12T10:00:00Z"),
    ]
}

fn version(found: Option<&Release>) -> Option<&str> {
    found.map(Release::version)
}

#[test]
fn a_fix_is_in_the_first_release_tagged_after_it() {
    let releases = releases();
    assert_eq!(
        version(first_with_fix(&releases, "2026-12-18T07:31:55Z", &[])),
        Some("0.7.95")
    );
    assert_eq!(
        version(first_with_fix(&releases, "2026-12-18T07:50:00Z", &[])),
        Some("0.7.95")
    );
    assert_eq!(
        version(first_with_fix(&releases, "2026-12-01T00:00:00Z", &[])),
        Some("0.7.89")
    );
}

#[test]
fn a_draft_release_has_nothing_yet() {
    assert_eq!(
        first_with_fix(&releases(), "2026-12-18T20:00:00Z", &[]).map(|r| r.version()),
        None
    );
}

#[test]
fn a_maintainer_naming_the_release_wins_over_when_it_was_closed() {
    let releases = releases();
    let said = [
        comment("NONE", "Still broken for me on 0.7.95"),
        comment(
            "OWNER",
            "Both suggestions are in v0.7.89: the installer now ends any stuck hook.",
        ),
    ];
    assert_eq!(
        version(first_with_fix(&releases, "2026-12-18T10:00:00Z", &said)),
        Some("0.7.89")
    );
}

#[test]
fn numbers_that_are_not_releases_are_passed_over() {
    let releases = releases();
    let said = [comment(
        "OWNER",
        "Happy to take a PR. Bump the CLI to 0.72.0 first.",
    )];
    assert_eq!(
        version(first_with_fix(&releases, "2026-12-18T07:31:55Z", &said)),
        Some("0.7.95")
    );
    let others = [comment("CONTRIBUTOR", "It's in 0.7.89")];
    assert_eq!(
        version(first_with_fix(&releases, "2026-12-18T07:31:55Z", &others)),
        Some("0.7.95")
    );
}
