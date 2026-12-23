// What the Board's ship window may offer past opening the pull request: having
// an agent fix failing checks, and merging once they pass. Asked before the
// pull request exists, of the branch it would merge into, so that what can't
// work is said there and not after the push.
use crate::githost::{glab_api, GitLabRepo};
use crate::pr_watch_github::{ask, can_push};
use crate::pull_request_merge::methods;
use serde::Serialize;
use serde_json::Value;
use std::path::Path;

const QUERY: &str = "query($owner:String!,$name:String!,$ref:String!){repository(owner:$owner,name:$name){viewerPermission mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed ref(qualifiedName:$ref){refUpdateRule{requiredApprovingReviewCount} rules(first:50){nodes{parameters{...on PullRequestParameters{requiredApprovingReviewCount}}}} target{...on Commit{statusCheckRollup{state}}}}}}";

/// GitLab's access levels.
const DEVELOPER: u64 = 30;
const MAINTAINER: u64 = 40;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ShipOptions {
    /// Why an agent can't be set to fix failing checks; absent when it can.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub no_fix: Option<String>,
    /// Why it can't merge by itself once they pass; absent when it can.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub no_merge: Option<String>,
    /// The branch it would merge into.
    pub base: String,
    pub methods: Vec<&'static str>,
}

/// How the repository stands, whichever forge it's on.
#[derive(Debug, PartialEq, Default)]
struct Repo {
    checks: bool,
    can_merge: bool,
    needs_review: bool,
    methods: Vec<&'static str>,
}

struct Words {
    site: &'static str,
    no_checks: &'static str,
}

const GITHUB: Words = Words {
    site: "GitHub",
    no_checks: "This repository has no GitHub Actions or other checks",
};
const GITLAB: Words = Words {
    site: "GitLab",
    no_checks: "This project has no GitLab pipelines",
};

#[tauri::command(async)]
pub fn ship_options(project_name: String) -> Result<ShipOptions, String> {
    let (root, remote) = crate::config::project_root(&project_name)?;
    if remote {
        let why = "This doesn't work for SSH projects.".to_string();
        return Ok(ShipOptions {
            no_fix: Some(why.clone()),
            no_merge: Some(why),
            base: String::new(),
            methods: Vec::new(),
        });
    }
    let base = crate::git::git_default_branch(root.clone());
    let (repo, words) = match crate::githost::gitlab(&root) {
        Some(repo) => (gitlab_repo(&root, &repo, &base)?, GITLAB),
        None => (github_repo(&root, &base)?, GITHUB),
    };
    Ok(options(repo, base, &words))
}

fn options(repo: Repo, base: String, words: &Words) -> ShipOptions {
    let no_fix =
        (!repo.checks).then(|| format!("{}, so there is nothing to fix.", words.no_checks));
    let no_merge = if !repo.checks {
        Some(format!(
            "{}, so lpm can't tell when it's ready.",
            words.no_checks
        ))
    } else if !repo.can_merge {
        Some(format!(
            "Your {} account can't merge into {base}.",
            words.site
        ))
    } else if repo.needs_review {
        Some(format!("Merging into {base} takes someone's review first."))
    } else {
        None
    };
    ShipOptions {
        no_fix,
        no_merge,
        base,
        methods: repo.methods,
    }
}

fn github_repo(root: &str, base: &str) -> Result<Repo, String> {
    let reference = format!("ref=refs/heads/{base}");
    let json = ask(root, QUERY, &["-f", &reference])?;
    let mut repo = parse_github(&json).ok_or("GitHub didn't say how this repository merges.")?;
    repo.checks |= has_workflows(root);
    Ok(repo)
}

fn parse_github(json: &str) -> Option<Repo> {
    let v: Value = serde_json::from_str(json).ok()?;
    let repo = v.pointer("/data/repository").filter(|r| r.is_object())?;
    let allowed = |k: &str| repo[k].as_bool().unwrap_or(true);
    let reviews = |at: &Value| at["requiredApprovingReviewCount"].as_u64().unwrap_or(0) > 0;
    let base = &repo["ref"];
    let by_ruleset = base
        .pointer("/rules/nodes")
        .and_then(Value::as_array)
        .is_some_and(|rules| rules.iter().any(|rule| reviews(&rule["parameters"])));
    Some(Repo {
        checks: base
            .pointer("/target/statusCheckRollup")
            .is_some_and(|rollup| !rollup.is_null()),
        can_merge: can_push(repo["viewerPermission"].as_str()),
        needs_review: by_ruleset || reviews(&base["refUpdateRule"]),
        methods: methods(
            allowed("mergeCommitAllowed"),
            allowed("squashMergeAllowed"),
            allowed("rebaseMergeAllowed"),
        ),
    })
}

/// Whether the checkout has a workflow that a push or a pull request starts.
fn has_workflows(root: &str) -> bool {
    let Ok(files) = std::fs::read_dir(Path::new(root).join(".github").join("workflows")) else {
        return false;
    };
    files.flatten().any(|file| {
        let path = file.path();
        path.extension().is_some_and(|e| e == "yml" || e == "yaml")
            && std::fs::read_to_string(&path)
                .is_ok_and(|text| text.contains("pull_request") || text.contains("push"))
    })
}

fn gitlab_repo(root: &str, repo: &GitLabRepo, base: &str) -> Result<Repo, String> {
    let project = glab_api(root, repo, "", &[])?;
    let branch = glab_api(
        root,
        repo,
        &format!("repository/branches/{}", urlencoding::encode(base)),
        &[],
    )
    .unwrap_or_default();
    parse_gitlab(
        &project,
        &branch,
        Path::new(root).join(".gitlab-ci.yml").is_file(),
    )
    .ok_or_else(|| "GitLab didn't say how this project merges.".into())
}

fn parse_gitlab(project: &str, branch: &str, has_file: bool) -> Option<Repo> {
    let project: Value = serde_json::from_str(project).ok()?;
    let branch: Value = serde_json::from_str(branch).unwrap_or_default();
    let level = ["project_access", "group_access"]
        .iter()
        .filter_map(|k| project["permissions"][k]["access_level"].as_u64())
        .max()
        .unwrap_or(0);
    let open_to_developers = !branch["protected"].as_bool().unwrap_or(false)
        || branch["developers_can_merge"].as_bool().unwrap_or(false);
    let elsewhere = project["ci_config_path"]
        .as_str()
        .is_some_and(|path| !path.is_empty());
    let (merge, squash) =
        crate::gitlab_merge::allowed_by(project["squash_option"].as_str().unwrap_or_default());
    Some(Repo {
        checks: (has_file || elsewhere)
            && project["builds_access_level"].as_str() != Some("disabled"),
        can_merge: level >= MAINTAINER || (level >= DEVELOPER && open_to_developers),
        needs_review: project["approvals_before_merge"].as_u64().unwrap_or(0) > 0,
        methods: methods(merge, squash, false),
    })
}

#[cfg(test)]
#[path = "ship_options_tests.rs"]
mod tests;
