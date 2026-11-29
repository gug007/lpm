use super::*;

#[test]
fn github_origins_become_their_web_page() {
    assert_eq!(
        github_web("git@github.com:acme/app.git").as_deref(),
        Some("https://github.com/acme/app")
    );
    assert_eq!(
        github_web("https://user:token@github.com/acme/app.git").as_deref(),
        Some("https://github.com/acme/app")
    );
    assert_eq!(
        github_web("ssh://git@github.acme.corp/team/app.git").as_deref(),
        Some("https://github.acme.corp/team/app")
    );
}

#[test]
fn other_hosts_and_ssh_aliases_get_no_page() {
    assert_eq!(github_web("git@bitbucket.org:acme/app.git"), None);
    assert_eq!(github_web("github-work:acme/app.git"), None);
    assert_eq!(github_web("/srv/git/app.git"), None);
    assert_eq!(github_web(""), None);
}

fn link(name: &str, remote_name: &str, gone: bool) -> LocalBranchLink {
    LocalBranchLink {
        name: name.into(),
        remote_name: remote_name.into(),
        gone,
    }
}

#[test]
fn each_local_branch_finds_its_branch_on_origin() {
    let heads = [
        "main\0origin/main\0",
        "feat/merged\0origin/feat/merged\0[gone]",
        "fix/old\0origin/main\0[behind 155]",
        "feat/pushed\0\0",
        "feat/local\0\0",
        "feat/fork\0upstream/feat/fork\0",
    ]
    .join("\n");
    let origin = "origin\norigin/main\norigin/feat/pushed\norigin/HEAD";
    assert_eq!(
        local_links(&heads, origin),
        vec![
            link("main", "main", false),
            link("feat/merged", "feat/merged", true),
            link("fix/old", "main", false),
            link("feat/pushed", "feat/pushed", false),
            link("feat/local", "", false),
            link("feat/fork", "", false),
        ]
    );
}

#[test]
fn github_pulls_keep_one_per_branch_and_skip_forks() {
    let json = r#"[
      {"number":175,"headRefName":"feat/merge","state":"MERGED","isDraft":false,"url":"u175","title":"Second","isCrossRepository":false},
      {"number":174,"headRefName":"feat/merge","state":"MERGED","isDraft":false,"url":"u174","title":"First","isCrossRepository":false},
      {"number":180,"headRefName":"patch-1","state":"OPEN","isDraft":false,"url":"u180","title":"From a fork","isCrossRepository":true},
      {"number":170,"headRefName":"feat/again","state":"CLOSED","isDraft":false,"url":"u170","title":"Closed","isCrossRepository":false},
      {"number":160,"headRefName":"feat/again","state":"OPEN","isDraft":true,"url":"u160","title":"Open","isCrossRepository":false}
    ]"#;
    let pulls = parse_github(json);
    assert_eq!(pulls.len(), 2);
    assert_eq!(pulls[0].branch, "feat/again");
    assert_eq!(
        (pulls[0].number, pulls[0].is_draft, pulls[0].others.clone()),
        (160, true, vec![170])
    );
    assert_eq!(pulls[1].branch, "feat/merge");
    assert_eq!((pulls[1].number, pulls[1].others.clone()), (175, vec![174]));
}

#[test]
fn unreadable_lists_have_no_pulls() {
    assert!(parse_github("gh: not logged in").is_empty());
    assert!(parse_gitlab("").is_empty());
}

#[test]
fn gitlab_merge_requests_read_as_pull_requests() {
    let json = r#"[
      {"iid":12,"web_url":"g12","state":"opened","title":"Draft: Trial","draft":true,"source_branch":"feat/trial","source_project_id":1,"target_project_id":1},
      {"iid":9,"web_url":"g9","state":"merged","title":"Invites","source_branch":"feat/invites","source_project_id":1,"target_project_id":1},
      {"iid":8,"web_url":"g8","state":"opened","title":"Fork","source_branch":"feat/invites","source_project_id":2,"target_project_id":1}
    ]"#;
    let pulls = parse_gitlab(json);
    assert_eq!(pulls.len(), 2);
    assert_eq!(
        (
            pulls[0].branch.as_str(),
            pulls[0].state.as_str(),
            pulls[0].others.clone()
        ),
        ("feat/invites", "MERGED", vec![])
    );
    assert_eq!(
        (
            pulls[1].state.as_str(),
            pulls[1].is_draft,
            pulls[1].title.as_str()
        ),
        ("OPEN", true, "Trial")
    );
}
