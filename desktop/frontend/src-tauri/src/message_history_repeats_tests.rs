use super::*;
use crate::message_history::{clear, prepare, query_with, QueryInput};
use crate::message_history_undo::{put_back, read};

fn history() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    prepare(&conn).unwrap();
    conn.execute_batch(
        r#"INSERT INTO message_folders (id, name, created_at) VALUES ('f1', 'Release', 1);
           INSERT INTO message_history
             (seq, id, text, project_name, terminal_id, terminal_label, at, images, is_draft, original_project)
           VALUES
             (1, 'c1', 'continue', 'web', 'hk', 'Claude', 10, '{}', 0, 'web'),
             (2, 'fix', 'Retry the webhook and check its signature', 'web', 'hk', 'Claude', 20, '{}', 0, 'web'),
             (3, 'c2', 'continue', 'web-ab12cd', 'hk2', 'Codex', 30, '{}', 0, 'web'),
             (4, 'c3', 'continue', 'api', 'hk3', 'Billing', 40, '{}', 0, 'api'),
             (5, 'draft', 'continue', 'web', 'hk', 'Claude', 50, '{}', 1, 'web'),
             (6, 'shot1', '[Image #1] fix this', 'web', 'hk', 'Claude', 60, '{"1":"/a.png"}', 0, 'web'),
             (7, 'shot2', '[Image #1] fix this', 'web', 'hk', 'Claude', 70, '{"1":"/b.png"}', 0, 'web');"#,
    )
    .unwrap();
    conn
}

fn input(scope: &str) -> QueryInput {
    QueryInput {
        scope: scope.into(),
        project_name: "web".into(),
        original_project: "web".into(),
        limit: 50,
        ..Default::default()
    }
}

fn listed(conn: &Connection, input: QueryInput) -> Vec<(String, i64)> {
    let rows = query_with(conn, &input).unwrap();
    rows.into_iter().map(|row| (row.id, row.sends)).collect()
}

fn found(conn: &Connection, scope: &str, search: &str) -> Vec<String> {
    let input = QueryInput {
        search: search.into(),
        ..input(scope)
    };
    listed(conn, input).into_iter().map(|(id, _)| id).collect()
}

fn want(rows: &[(&str, i64)]) -> Vec<(String, i64)> {
    rows.iter().map(|(id, n)| (id.to_string(), *n)).collect()
}

#[test]
fn a_prompt_sent_often_is_listed_once_where_it_was_last_sent() {
    let conn = history();
    let project = [
        ("shot2", 1),
        ("shot1", 1),
        ("draft", 1),
        ("c2", 2),
        ("fix", 1),
    ];
    assert_eq!(listed(&conn, input("project")), want(&project));
    let all = [
        ("shot2", 1),
        ("shot1", 1),
        ("draft", 1),
        ("c3", 3),
        ("fix", 1),
    ];
    assert_eq!(listed(&conn, input("all")), want(&all));
}

#[test]
fn pages_go_on_past_a_repeat_without_listing_it_again() {
    let conn = history();
    let mut input = QueryInput {
        limit: 1,
        ..input("all")
    };
    let mut seen = Vec::new();
    while let Some(row) = query_with(&conn, &input).unwrap().pop() {
        input.cursor_at = Some(row.at);
        input.cursor_seq = Some(row.seq);
        seen.push(row.id);
    }
    assert_eq!(seen, ["shot2", "shot1", "draft", "c3", "fix"]);
}

#[test]
fn recall_still_reads_every_send() {
    let conn = history();
    let input = QueryInput {
        every_send: true,
        ..input("project")
    };
    assert_eq!(listed(&conn, input).len(), 6);
}

#[test]
fn a_search_finds_its_words_in_any_order_and_a_quoted_phrase_as_it_is() {
    let conn = history();
    assert_eq!(found(&conn, "all", "signature webhook retry"), ["fix"]);
    assert_eq!(found(&conn, "all", "signature claude"), ["fix"]);
    assert_eq!(found(&conn, "all", "\"check its signature\""), ["fix"]);
    assert!(found(&conn, "all", "\"signature check\"").is_empty());
    assert!(found(&conn, "all", "signature missing").is_empty());
    assert!(found(&conn, "all", "100%").is_empty());
}

#[test]
fn a_search_for_a_tab_lists_what_was_last_sent_there() {
    let conn = history();
    assert_eq!(found(&conn, "all", "continue codex"), ["c2"]);
    assert_eq!(found(&conn, "all", "billing"), ["c3"]);
}

#[test]
fn a_star_is_the_prompts_and_goes_from_every_send_of_it() {
    let conn = history();
    let starred = |scope: &str| {
        let input = QueryInput {
            collection: "favorites".into(),
            ..input(scope)
        };
        listed(&conn, input)
    };
    conn.execute_batch("UPDATE message_history SET favorite = 1 WHERE id = 'c1';")
        .unwrap();
    assert_eq!(starred("all"), want(&[("c3", 3)]));
    assert!(query_with(&conn, &input("all")).unwrap()[3].favorite);
    assert!(!toggle_favorite(&conn, "c3", "all").unwrap());
    assert!(starred("all").is_empty());
    assert!(toggle_favorite(&conn, "c2", "project").unwrap());
    assert_eq!(starred("project"), want(&[("c2", 2)]));
    assert!(!read(&conn, "c3").unwrap().unwrap().row.favorite);
    assert!(!toggle_favorite(&conn, "gone", "all").unwrap());
}

#[test]
fn a_prompt_sent_again_stays_in_its_folder() {
    let conn = history();
    set_folder(&conn, "c2", "project", Some("f1".into())).unwrap();
    conn.execute_batch(
        "INSERT INTO message_history (id, text, project_name, terminal_id, terminal_label, at, original_project) \
         VALUES ('c4', 'continue', 'web', 'hk', 'Claude', 90, 'web');",
    )
    .unwrap();
    let filed = QueryInput {
        collection: "f1".into(),
        ..input("all")
    };
    assert_eq!(listed(&conn, filed.clone()), want(&[("c4", 4)]));
    let row = query_with(&conn, &filed).unwrap().remove(0);
    assert_eq!(row.folder_id.as_deref(), Some("f1"));
    set_folder(&conn, "c4", "all", None).unwrap();
    assert!(listed(&conn, filed).is_empty());
}

#[test]
fn deleting_takes_every_send_in_the_scope_and_undo_brings_all_back() {
    let conn = history();
    let before = listed(&conn, input("all"));
    let kept = take_all(&conn, "c2", "project").unwrap().unwrap();
    assert_eq!(kept.row.id, "c2");
    assert_eq!(kept.others.len(), 1);
    assert_eq!(found(&conn, "all", "continue"), ["draft", "c3"]);
    let wire = serde_json::to_value(&kept).unwrap();
    put_back(&conn, &serde_json::from_value(wire).unwrap()).unwrap();
    assert_eq!(listed(&conn, input("all")), before);
    let one = take_all(&conn, "shot2", "all").unwrap().unwrap();
    assert!(serde_json::to_value(&one).unwrap().get("others").is_none());
    assert!(take_all(&conn, "shot2", "all").unwrap().is_none());
}

#[test]
fn clearing_history_keeps_a_starred_prompt_with_its_count() {
    let conn = history();
    conn.execute_batch("UPDATE message_history SET favorite = 1 WHERE id = 'c1';")
        .unwrap();
    clear(&conn, "project", "web", "web").unwrap();
    assert_eq!(
        listed(&conn, input("all")),
        want(&[("draft", 1), ("c3", 3)])
    );
}

#[test]
fn finds_the_sends_by_their_index() {
    let conn = history();
    let sql = format!(
        "EXPLAIN QUERY PLAN SELECT id FROM message_history m WHERE {}",
        last_send("all", "")
    );
    let plan: Vec<String> = conn
        .prepare(&sql)
        .unwrap()
        .query_map([], |r| r.get(3))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert!(
        plan.iter()
            .any(|step| step.contains("idx_mh_words (<expr>=? AND at>?)")),
        "{plan:?}"
    );
}

#[test]
fn stores_the_same_images_the_same_way() {
    let images = |keys: &[&str]| {
        let pairs = keys.iter().map(|k| (k.to_string(), format!("/{k}.png")));
        images_json(&pairs.collect())
    };
    assert_eq!(images(&["2", "1", "3"]), images(&["3", "2", "1"]));
}
