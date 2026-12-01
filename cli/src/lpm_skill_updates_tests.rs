use super::*;

fn source(name: &str, kind: &str, update: bool, problem: Option<&str>) -> Source {
    Source {
        name: name.into(),
        kind: kind.into(),
        label: "mattpocock/skills".into(),
        update_available: update,
        problem: problem.map(str::to_string),
    }
}

#[test]
fn the_table_says_where_each_skill_came_from_and_how_it_stands() {
    let table = render(&[
        source("grilling", "git", true, None),
        source("use-spark", "skills", false, None),
        source("docs", "skills", false, Some("Only skills installed from GitHub can be checked.")),
    ]);
    let lines: Vec<&str> = table.lines().collect();
    assert!(lines[0].starts_with("SKILL"));
    assert!(lines[1].contains("/grilling") && lines[1].contains("git clone") && lines[1].ends_with("update available"));
    assert!(lines[2].contains("skills.sh") && lines[2].ends_with("up to date"));
    assert!(lines[3].ends_with("Only skills installed from GitHub can be checked."));
}

#[test]
fn the_apps_reply_reads_with_or_without_a_check() {
    let reply = json!({ "sources": [{ "name": "grilling", "kind": "git", "label": "~/code/skills", "updateAvailable": true }], "checkedAt": null });
    let updates: Updates = read(&reply).unwrap();
    assert_eq!(updates.sources, [Source { label: "~/code/skills".into(), ..source("grilling", "git", true, None) }]);
    assert!(updates.checked_at.is_none());
}
