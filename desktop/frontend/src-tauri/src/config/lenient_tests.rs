use super::{build_base_layer, build_input_infos, ActionsYaml};

fn layer(yml: &str) -> std::collections::BTreeMap<String, super::ActionFull> {
    build_base_layer(&serde_norway::from_str::<ActionsYaml>(yml).unwrap())
}

#[test]
fn list_inputs_read_like_the_map_form() {
    let actions = layer(
        "actions:\n  greet:\n    cmd: echo {{who}}\n    inputs:\n      - key: who\n        label: Who\n        default: World\n",
    );
    let infos = build_input_infos(&actions["greet"].inputs);
    assert_eq!(infos.len(), 1);
    assert_eq!(infos[0].key, "who");
    assert_eq!(infos[0].label, "Who");
    assert_eq!(infos[0].default, "World");
}

#[test]
fn one_malformed_action_drops_only_itself() {
    let yml = "extends: [web-tools]\nactions:\n  echo: echo hi\n  pick:\n    cmd: x\n    inputs:\n      c:\n        type: radio\n        options:\n          - label: Only label\nterminals:\n  shell: zsh\n";
    let y: ActionsYaml = serde_norway::from_str(yml).unwrap();
    assert_eq!(y.extends, vec!["web-tools"]);
    let actions = build_base_layer(&y);
    assert!(actions.contains_key("echo"));
    assert!(actions.contains_key("shell"));
    assert!(!actions.contains_key("pick"));
}

#[test]
fn a_malformed_child_drops_only_itself() {
    let actions = layer("actions:\n  deploy:\n    actions:\n      prod: ./deploy prod\n      bad:\n        cmd: [1]\n");
    let children: Vec<&String> = actions["deploy"].actions.keys().collect();
    assert_eq!(children, vec!["prod"]);
}

#[test]
fn a_keyless_list_input_drops_its_action() {
    assert!(
        layer("actions:\n  greet:\n    cmd: x\n    inputs:\n      - label: Who\n").is_empty()
    );
}
