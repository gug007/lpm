use super::*;
use crate::readyspec::ReadySpec;

fn service(port: i64) -> ServiceFull {
    ServiceFull {
        cmd: "npm run dev".into(),
        port,
        ..Default::default()
    }
}

fn services() -> BTreeMap<String, ServiceFull> {
    let mut web = service(3000);
    web.env
        .insert("API_URL".into(), "http://localhost:3001".into());
    web.ready = Some(ReadySpec::Port(3001));
    BTreeMap::from([
        ("web".to_string(), web),
        ("api".to_string(), service(3001)),
        ("worker".to_string(), service(0)),
    ])
}

#[test]
fn a_copy_runs_each_service_on_its_own_port() {
    let mut all = services();
    let shift = Shift::new(Some(100), Some(2));
    let moved = move_services(shift, &mut all, &HashSet::new());
    assert_eq!(all["web"].port, 3200);
    assert_eq!(all["api"].port, 3201);
    assert_eq!(all["worker"].port, 0);
    assert_eq!(moved.base_of("web"), Some(3000));
    assert_eq!(moved.base_of("worker"), None);

    launch(shift, &moved, &mut all);
    let web = &all["web"];
    assert_eq!(web.env["PORT"], "3200");
    assert_eq!(web.env["LPM_PORT_API"], "3201");
    assert_eq!(web.env["LPM_PORT_OFFSET"], "200");
    assert_eq!(web.env["API_URL"], "http://localhost:3201");
    assert_eq!(web.ready, Some(ReadySpec::Port(3201)));
    assert!(!all["worker"].env.contains_key("PORT"));
}

#[test]
fn a_port_the_copy_sets_itself_stays() {
    let mut all = services();
    let pinned = HashSet::from(["api".to_string()]);
    move_services(Shift::new(Some(100), Some(1)), &mut all, &pinned);
    assert_eq!(all["web"].port, 3100);
    assert_eq!(all["api"].port, 3001);
}

#[test]
fn nothing_changes_while_copies_share_the_originals_ports() {
    let mut all = services();
    let moved = move_services(None, &mut all, &HashSet::new());
    launch(None, &moved, &mut all);
    assert_eq!(all["web"].port, 3000);
    assert!(!all["web"].env.contains_key("PORT"));
    assert_eq!(all["web"].env.len(), 1);
}

#[test]
fn the_original_gets_its_ports_in_its_env_without_moving() {
    let mut all = services();
    let shift = Shift::new(Some(100), None);
    let moved = move_services(shift, &mut all, &HashSet::new());
    launch(shift, &moved, &mut all);
    assert_eq!(all["web"].port, 3000);
    assert_eq!(all["web"].env["PORT"], "3000");
    assert_eq!(all["web"].env["API_URL"], "http://localhost:3001");
    assert_eq!(all["web"].ready, Some(ReadySpec::Port(3001)));
}

#[test]
fn copy_ports_is_written_as_true_for_the_usual_step() {
    assert_eq!(copy_ports_value(None).unwrap(), None);
    assert_eq!(copy_ports_value(Some(100)).unwrap(), Some(Yaml::Bool(true)));
    assert_eq!(copy_ports_value(Some(10)).unwrap(), Some(10.into()));
    assert!(copy_ports_value(Some(0)).is_err());
}
