use super::*;

const TODAY: &str = "2026-12-11";

fn todos() -> Vec<Todo> {
    let todo = |id: &str, project: &str, status: &str, rank: i64, next_on: &str| {
        json!({ "id": id, "project": project, "text": format!("{id} title\nmore"),
                "status": status, "rank": rank, "nextOn": next_on, "createdAt": 1 })
    };
    read(
        &json!([
            todo("held0000-1", "app", "todo", 5, "2026-12-29"),
            todo("dddd0000-1", "app", "todo", 3, ""),
            todo("aaaa0000-1", "app", "todo", 0, ""),
            todo("bbbb0000-1", "", "todo", 1, ""),
            todo("cccc0000-1", "api", "todo", 2, ""),
            todo("rrrr0000-1", "app", "review", 0, ""),
            todo("done0000-1", "app", "done", 0, ""),
        ]),
        &Value::Null,
    )
}

fn shape(sections: &[Section]) -> Vec<(&'static str, Vec<String>)> {
    sections
        .iter()
        .map(|s| {
            (
                s.key,
                s.todos.iter().map(|t| t.id[..4].to_string()).collect(),
            )
        })
        .collect()
}

fn ids(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

#[test]
fn lists_the_pages_sections_in_its_order() {
    let todos = todos();
    assert_eq!(
        shape(&sections(&todos, &Scope::All, true)),
        [
            ("review", ids(&["rrrr"])),
            ("upNext", ids(&["aaaa", "bbbb", "cccc"])),
            ("later", ids(&["dddd", "held"])),
            ("done", ids(&["done"])),
        ]
    );
}

#[test]
fn a_dated_todo_is_never_up_next() {
    let todos = todos();
    assert_eq!(
        shape(&sections(&todos, &Scope::Project("app".into()), false)),
        [
            ("review", ids(&["rrrr"])),
            ("upNext", ids(&["aaaa", "dddd"])),
            ("later", ids(&["held"])),
        ]
    );
    let inbox = sections(&todos, &Scope::Project(String::new()), false);
    assert_eq!(shape(&inbox), [("upNext", ids(&["bbbb"]))]);
}

#[test]
fn an_id_is_found_by_the_start_only_it_has() {
    let todos = todos();
    assert_eq!(find(&todos, "AAAA").unwrap().id, "aaaa0000-1");
    assert!(find(&todos, "zzzz")
        .unwrap_err()
        .message()
        .contains("--all"));
    assert!(find(&todos, "").is_err());
    let mut twins = todos;
    twins[1].id = "aaaa1111-1".into();
    assert!(find(&twins, "aaaa")
        .unwrap_err()
        .message()
        .contains("more than one"));
}

#[test]
fn days_read_short_with_the_year_only_when_far() {
    assert_eq!(day_label("2026-12-29", TODAY), "Dec 29");
    assert_eq!(day_label("2027-01-05", TODAY), "Jan 5");
    assert_eq!(day_label("2027-12-11", TODAY), "Dec 11, 2027");
    assert_eq!(day_label("soon", TODAY), "soon");
}

#[test]
fn the_json_keeps_the_apps_fields_and_adds_the_section() {
    let todos = todos();
    let out = render_json(&sections(&todos, &Scope::All, false), TODAY);
    assert_eq!(out["today"], TODAY);
    let held = out["todos"].as_array().unwrap().last().unwrap();
    assert_eq!(held["section"], "later");
    assert_eq!(held["title"], "held0000-1 title");
    assert_eq!(held["nextOn"], "2026-12-29");
}

#[test]
fn a_todo_waiting_in_a_tabs_prompt_box_says_so() {
    let item = |status: &str, tab: &str| {
        json!({ "id": "aaaa0000-1", "project": "app", "text": "Fix the cart", "status": status,
                "agent": "claude", "tab": tab, "createdAt": 1, "runAt": 1 })
    };
    let todos = read(
        &json!([
            item("todo", "app|app-3"),
            item("todo", ""),
            item("running", "app|app-3"),
        ]),
        &Value::Null,
    );
    let states: Vec<String> = todos.iter().map(|t| t.state(TODAY, 1)).collect();
    assert_eq!(states[0], "waiting in a tab");
    assert!(states[1].starts_with("added "), "{}", states[1]);
    assert!(states[2].starts_with("claude started "), "{}", states[2]);
}

#[test]
fn one_whose_agent_asks_comes_first_and_says_so() {
    let item = |id: &str, status: &str| {
        json!({ "id": id, "project": "app", "text": "Fix the cart", "status": status,
                "agent": "claude", "createdAt": 1, "runAt": 1 })
    };
    let items = json!([
        item("rrrr0000-1", "review"),
        item("asks0000-1", "running"),
        item("work0000-1", "running"),
    ]);
    let todos = read(&items, &json!(["asks0000-1"]));
    assert_eq!(
        shape(&sections(&todos, &Scope::All, false)),
        [
            ("answer", ids(&["asks"])),
            ("review", ids(&["rrrr"])),
            ("running", ids(&["work"])),
        ]
    );
    assert_eq!(todos[1].state(TODAY, 1), "claude needs you");
}

#[test]
fn a_run_says_how_it_ended() {
    let said = |ended: Value| {
        let item = json!({ "id": "a", "status": "review", "agent": "codex", "ended": ended });
        read(&json!([item]), &Value::Null)[0].state(TODAY, 1)
    };
    assert_eq!(said(json!("finished")), "codex finished");
    assert_eq!(said(json!("stopped")), "codex stopped");
    assert_eq!(said(json!("error")), "codex hit a problem");
    assert_eq!(said(Value::Null), "codex finished");
}
