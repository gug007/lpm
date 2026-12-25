use super::def::{Agent, Group};
use super::tests::{stdio, Sandbox, MAIN, SECRET};
use super::*;

#[test]
fn saving_a_server_only_some_accounts_have_adds_it_to_the_rest_and_changes_no_other() {
    let sb = Sandbox::new("some");
    sb.write(&sb.main(), MAIN);
    sb.write(&sb.work(), "{\n  \"theme\": \"light\"\n}\n");
    assert_eq!(
        sb.row("global:alpha").problem.as_ref().unwrap().kind,
        "accounts"
    );
    let form = sb.form("global:alpha");
    let mut input = stdio("alpha", Group::Global, &[Agent::Claude]);
    input.previous = Some(form.key.clone());
    input.base = form.base.clone();
    input.command = form.command.clone();
    input.args = form.args.clone();
    save::save(&sb.places(), &input).unwrap();
    assert_eq!(std::fs::read_to_string(sb.main()).unwrap(), MAIN);
    let work = sb.json(&sb.work());
    assert_eq!(work["mcpServers"]["alpha"]["command"], "a");
    assert_eq!(work["theme"], "light");
    assert!(sb.row("global:alpha").problem.is_none());
}

#[test]
fn an_account_given_its_own_server_of_that_name_meanwhile_is_never_overwritten() {
    let sb = Sandbox::new("somerace");
    sb.write(&sb.main(), MAIN);
    sb.write(&sb.work(), "{}\n");
    let form = sb.form("global:alpha");
    let theirs = "{\n  \"mcpServers\": {\n    \"alpha\": { \"command\": \"theirs\" }\n  }\n}\n";
    sb.write(&sb.work(), theirs);
    let mut input = stdio("alpha", Group::Global, &[Agent::Claude]);
    input.previous = Some(form.key.clone());
    input.base = form.base.clone();
    assert_eq!(save::save(&sb.places(), &input).unwrap_err(), "modified");
    assert_eq!(std::fs::read_to_string(sb.main()).unwrap(), MAIN);
    assert_eq!(std::fs::read_to_string(sb.work()).unwrap(), theirs);
}

#[test]
fn a_server_set_up_differently_names_every_place_a_save_would_change() {
    let sb = Sandbox::new("differs");
    sb.write(&sb.main(), MAIN);
    sb.write(
        &sb.work(),
        &format!(
            "{{\n  \"mcpServers\": {{\n    \"alpha\": {{ \"command\": \"a\", \"env\": {{ \"KEY\": \"{SECRET}\" }} }}\n  }}\n}}\n"
        ),
    );
    let said = |sb: &Sandbox| {
        let problem = sb.row("global:alpha").problem.unwrap();
        assert_eq!(problem.kind, "differs");
        problem.text
    };
    assert_eq!(
        said(&sb),
        "Set up differently in the Claude Code account Work."
    );
    sb.write(&sb.codex(), "[mcp_servers.alpha]\ncommand = \"other\"\n");
    assert_eq!(
        said(&sb),
        "Set up differently in the Claude Code account Work and in Codex."
    );
    let mut places = sb.places();
    places.account_names.clear();
    let unnamed = listed(&places)
        .servers
        .into_iter()
        .find(|r| r.key == "global:alpha")
        .and_then(|r| r.problem)
        .unwrap();
    assert!(unnamed.text.contains(".claude.json"), "{}", unnamed.text);
    assert!(!unnamed.text.contains(SECRET));
}
