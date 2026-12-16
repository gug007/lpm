use super::*;

fn yaml(text: &str) -> Yaml {
    serde_norway::from_str(text).unwrap()
}

#[test]
fn copy_ports_is_off_unless_asked_for() {
    assert_eq!(step_of(None), None);
    assert_eq!(step_of(Some(&yaml("false"))), None);
    assert_eq!(step_of(Some(&yaml("on"))), None);
    assert_eq!(step_of(Some(&yaml("0"))), None);
    assert_eq!(step_of(Some(&yaml("70000"))), None);
    assert_eq!(step_of(Some(&yaml("true"))), Some(DEFAULT_STEP));
    assert_eq!(step_of(Some(&yaml("10"))), Some(10));
}

#[test]
fn slots_are_positive_and_the_lowest_free_one_is_reused() {
    assert_eq!(slot_of(Some(&yaml("0"))), None);
    assert_eq!(slot_of(Some(&yaml("two"))), None);
    assert_eq!(slot_of(Some(&yaml("2"))), Some(2));
    assert_eq!(free_slot([]), 1);
    assert_eq!(free_slot([1, 2, 4]), 3);
    assert_eq!(free_slot([2, 3]), 1);
}

#[test]
fn a_copy_moves_by_its_slot_and_the_original_stays() {
    assert_eq!(Shift::new(None, Some(2)), None);
    let original = Shift::new(Some(100), None).unwrap();
    assert_eq!(original.port(3000), 3000);
    let second = Shift::new(Some(100), Some(2)).unwrap();
    assert_eq!(second.port(3000), 3200);
    assert_eq!(second.port(0), 0);
    assert_eq!(second.port(65500), 65500);
}

#[test]
fn env_keys_are_shell_names() {
    assert_eq!(env_key("web"), "LPM_PORT_WEB");
    assert_eq!(env_key("api-v2.local"), "LPM_PORT_API_V2_LOCAL");
}

#[test]
fn only_local_urls_on_the_originals_ports_move() {
    let moved = BTreeMap::from([(3001, 3101)]);
    assert_eq!(
        move_url("http://localhost:3001/api?x=1", &moved).as_deref(),
        Some("http://localhost:3101/api?x=1")
    );
    assert_eq!(
        move_url("http://127.0.0.1:3001", &moved).as_deref(),
        Some("http://127.0.0.1:3101")
    );
    assert_eq!(move_url("http://example.com:3001", &moved), None);
    assert_eq!(move_url("http://localhost:3002", &moved), None);
    assert_eq!(move_url("localhost:3001", &moved), None);
}

#[test]
fn a_service_learns_its_own_port_and_its_neighbours() {
    let shift = Shift::new(Some(100), Some(1)).unwrap();
    let ports = BTreeMap::from([
        ("web".to_string(), 3100),
        ("api".to_string(), 3101),
        ("tail".to_string(), 0),
    ]);
    let moved = BTreeMap::from([(3000, 3100), (3001, 3101)]);
    let mut env = BTreeMap::from([
        ("API_URL".to_string(), "http://localhost:3001".to_string()),
        ("API_PORT".to_string(), "3001".to_string()),
        ("TIMEOUT".to_string(), "3000".to_string()),
        ("LPM_PORT_API".to_string(), "9999".to_string()),
    ]);
    launch_env(&mut env, Some(3100), &ports, &moved, shift);
    assert_eq!(env["PORT"], "3100");
    assert_eq!(env["LPM_PORT_WEB"], "3100");
    assert_eq!(env["LPM_PORT_API"], "9999");
    assert_eq!(env["LPM_PORT_OFFSET"], "100");
    assert_eq!(env["API_URL"], "http://localhost:3101");
    assert_eq!(env["API_PORT"], "3101");
    assert_eq!(env["TIMEOUT"], "3000");
    assert!(!env.contains_key("LPM_PORT_TAIL"));
}

#[test]
fn a_port_the_service_sets_itself_wins_unless_it_is_the_originals() {
    let shift = Shift::new(Some(100), Some(1)).unwrap();
    let moved = BTreeMap::from([(3000, 3100)]);
    let mut own = BTreeMap::from([("PORT".to_string(), "8080".to_string())]);
    launch_env(&mut own, Some(3100), &BTreeMap::new(), &moved, shift);
    assert_eq!(own["PORT"], "8080");
    let mut original = BTreeMap::from([("PORT".to_string(), "3000".to_string())]);
    launch_env(&mut original, Some(3100), &BTreeMap::new(), &moved, shift);
    assert_eq!(original["PORT"], "3100");
}
