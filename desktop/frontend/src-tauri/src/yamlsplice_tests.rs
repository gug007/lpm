use super::*;

const HAND_WRITTEN: &str = "\
# Ask the platform team before you change ports
name: api
root: ~/code/api   # the main checkout

services:
  # Needs the database first
  web:
    cmd: PORT=3000 node app.js   # keep in step with the proxy
    port: 3000

  worker: {cmd: \"node worker.js\", port: 3001}

actions:
  test: {cmd: \"sh test.sh\", label: \"Test\"}
# label: Payments
";

fn edited(text: &str, edit: impl FnOnce(&mut Mapping)) -> String {
    let mut doc: Value = serde_norway::from_str(text).unwrap();
    edit(doc.as_mapping_mut().unwrap());
    let out = render(text, &doc).unwrap();
    assert_eq!(serde_norway::from_str::<Value>(&out).unwrap(), doc);
    out
}

fn set(key: &str, value: impl Into<Value>) -> impl FnOnce(&mut Mapping) {
    let (key, value) = (key.to_string(), value.into());
    move |map| {
        map.insert(key.into(), value);
    }
}

#[test]
fn a_new_key_leaves_every_other_line_alone() {
    let out = edited(HAND_WRITTEN, set("codexAccount", "work"));
    assert_eq!(
        out,
        HAND_WRITTEN.replace(
            "# label: Payments\n",
            "codexAccount: work\n# label: Payments\n"
        )
    );
}

#[test]
fn taking_the_key_out_again_gives_the_file_back() {
    let with = edited(HAND_WRITTEN, set("codexAccount", "work"));
    let without = edited(&with, |map| {
        map.shift_remove("codexAccount");
    });
    assert_eq!(without, HAND_WRITTEN);
}

#[test]
fn a_changed_value_keeps_the_comment_beside_it() {
    let out = edited(HAND_WRITTEN, set("root", "~/code/other"));
    assert_eq!(
        out,
        HAND_WRITTEN.replace("root: ~/code/api ", "root: ~/code/other ")
    );
}

#[test]
fn a_hash_inside_the_value_is_not_a_comment() {
    let out = edited("label: \"a # b\" # why\n", set("label", "c"));
    assert_eq!(out, "label: c # why\n");
    assert_eq!(edited("label: a#b\n", set("label", "c")), "label: c\n");
}

#[test]
fn a_change_deep_inside_touches_only_its_own_lines() {
    let out = edited(HAND_WRITTEN, |map| {
        map["services"]["web"]["port"] = 4000.into();
        map["services"]["worker"]["port"] = 4001.into();
    });
    let want = HAND_WRITTEN
        .replace("    port: 3000\n", "    port: 4000\n")
        .replace(
            "  worker: {cmd: \"node worker.js\", port: 3001}\n",
            "  worker:\n    cmd: node worker.js\n    port: 4001\n",
        );
    assert_eq!(out, want);
}

#[test]
fn a_list_at_its_keys_own_indent_belongs_to_that_key() {
    let text = "claudeAccounts:\n- default # mine\n- work\nname: api # short\n";
    let out = edited(text, set("name", "web"));
    assert_eq!(out, text.replace("api", "web"));
    let out = edited(text, |map| {
        map.shift_remove("claudeAccounts");
    });
    assert_eq!(out, "name: api # short\n");
}

#[test]
fn text_blocks_and_missing_last_line_ends_survive() {
    let text = "about: |\n  First line\n\n  # not a comment\nname: api";
    let out = edited(text, set("copySlot", 2));
    assert_eq!(out, format!("{text}\ncopySlot: 2\n"));
    let out = edited(text, set("about", "One\nTwo\n"));
    assert_eq!(out, "about: |\n  One\n  Two\nname: api");
}

#[test]
fn windows_line_ends_stay_windows_line_ends() {
    let out = edited("# mine\r\nname: api\r\n", set("codexAccount", "work"));
    assert_eq!(out, "# mine\r\nname: api\r\ncodexAccount: work\r\n");
}

#[test]
fn the_order_asked_for_is_the_order_written() {
    let text = "actions:\n  # first\n  a: one\n  b: two\nname: api # short\n";
    let out = edited(text, |map| {
        map["actions"] = serde_norway::from_str("{b: two, a: one}").unwrap();
    });
    assert_eq!(out, "actions:\n  b: two\n  a: one\nname: api # short\n");
}

#[test]
fn what_cannot_be_kept_is_still_written_right() {
    for text in [
        "base: &base\n  port: 1\ncopy: *base\n",
        "{name: api, label: Api}\n",
        "? name\n: api\n",
        "name: [a,\nb]\n",
        "name: api\n...\n",
    ] {
        edited(text, set("codexAccount", "work"));
        edited(text, |map| {
            map.insert("base".into(), "gone".into());
        });
    }
    assert_eq!(
        render("", &serde_norway::from_str("a: 1").unwrap()).unwrap(),
        "a: 1\n"
    );
}
