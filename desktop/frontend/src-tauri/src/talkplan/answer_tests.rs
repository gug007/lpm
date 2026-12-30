use super::*;

fn tab(key: &str, project: &str, label: &str) -> TalkTab {
    TalkTab {
        key: key.into(),
        project: project.into(),
        label: label.into(),
        agent: "claude".into(),
        ..TalkTab::default()
    }
}

fn now() -> Now {
    Now {
        projects: vec![
            ProjectNow {
                name: "saas-app".into(),
                label: "SaaS app".into(),
                services: vec!["web".into(), "worker".into()],
            },
            ProjectNow {
                name: "glimpse".into(),
                label: "glimpse".into(),
                services: Vec::new(),
            },
        ],
        agents: vec![
            (tab("k1", "saas-app", "Fix checkout"), AgentNow::Working),
            (tab("k2", "glimpse", "Docs"), AgentNow::Waiting),
        ],
        todos: vec![TodoNow {
            project: "saas-app".into(),
            title: "Retry the webhook".into(),
            status: TodoStatus::Todo,
            asks: false,
        }],
    }
}

fn ask(about: About, project: &str, tab: &str) -> Value {
    compose(
        &Question {
            about,
            project: project.into(),
            tab: tab.into(),
        },
        &now(),
    )
}

#[test]
fn says_what_is_running() {
    assert_eq!(
        ask(About::Services, "", "")["answer"]["title"],
        "One project is running."
    );
    assert_eq!(
        ask(About::Services, "saas-app", "")["answer"]["title"],
        "SaaS app is running web, worker."
    );
    assert_eq!(
        ask(About::Services, "glimpse", "")["answer"]["title"],
        "glimpse isn't running."
    );
}

#[test]
fn says_what_an_agent_is_doing() {
    let one = ask(About::Agents, "", "k1");
    assert_eq!(
        one["answer"]["title"],
        "Fix checkout in SaaS app is working."
    );
    let all = ask(About::Agents, "", "");
    assert_eq!(all["answer"]["title"], "1 working and 1 waiting for you.");
    assert_eq!(all["answer"]["lines"].as_array().unwrap().len(), 2);
}

#[test]
fn lists_what_is_up_next() {
    let todos = ask(About::Todos, "saas-app", "");
    assert_eq!(todos["answer"]["title"], "One to-do waiting in SaaS app.");
    assert_eq!(todos["answer"]["lines"][0], "Up next: Retry the webhook.");
    assert!(todos["answer"]["say"]
        .as_str()
        .unwrap()
        .starts_with("One to-do waiting"));
}

#[test]
fn puts_what_waits_for_an_answer_first() {
    let todo = |title: &str, status, asks| TodoNow {
        project: "saas-app".into(),
        title: title.into(),
        status,
        asks,
    };
    let now = Now {
        todos: vec![
            todo("Export invoices", TodoStatus::Review, false),
            todo("Fix the crash", TodoStatus::Running, true),
            todo("Move emails", TodoStatus::Running, false),
        ],
        ..now()
    };
    let q = Question {
        about: About::Todos,
        project: String::new(),
        tab: String::new(),
    };
    assert_eq!(
        compose(&q, &now)["answer"]["lines"],
        json!([
            "Needs your answer: Fix the crash.",
            "Needs your review: Export invoices.",
            "Running: Move emails."
        ])
    );
}

#[test]
fn a_question_names_only_what_is_there() {
    let ctx = TalkContext {
        projects: vec![super::super::TalkProject {
            name: "saas-app".into(),
            ..Default::default()
        }],
        tabs: vec![tab("k1", "saas-app", "Fix checkout")],
        ..TalkContext::default()
    };
    let q = question(
        &json!({ "about": "agents", "project": "nope", "tab": "Fix checkout" }),
        &ctx,
    );
    assert_eq!(
        q["question"],
        json!({ "about": "agents", "project": "", "tab": "k1" })
    );
    assert_eq!(question(&json!({ "about": "weather" }), &ctx)["ok"], false);
}
