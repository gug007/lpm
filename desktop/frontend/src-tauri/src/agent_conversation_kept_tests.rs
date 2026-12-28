use super::*;

fn item(id: &str, text: &str) -> Item {
    Item {
        id: id.into(),
        at: Some(1),
        body: Body::Text {
            text: text.into(),
            media: Vec::new(),
        },
    }
}

fn kept(marks: Vec<String>) -> Kept {
    Kept {
        from: "a".into(),
        before: "z".into(),
        marks,
    }
}

#[test]
fn an_entry_goes_out_with_a_mark_of_what_it_says() {
    let out = marked(&[item("a", "1"), item("a", "2"), item("b", "1")]);
    let mark = |n: usize| out[n]["v"].as_str().unwrap();
    assert_eq!(out[0]["text"], json!("1"));
    assert_eq!(mark(0).len(), 2 * HALF);
    assert_eq!(mark(0)[..HALF], mark(1)[..HALF]);
    assert_ne!(mark(0), mark(1));
    assert_ne!(mark(0)[..HALF], mark(2)[..HALF]);
    // The same in every build: a phone gives back the marks of the last one.
    assert_eq!(hash(b"a"), 0x00dd_a00a);
}

#[test]
fn only_what_changed_since_is_not_what_the_reader_holds() {
    let was = [item("a", "1"), item("b", "running"), item("c", "3")];
    let marks = was.iter().map(mark).collect();
    let now = [item("a", "1"), item("b", "done"), item("c", "3")];
    let held = kept(marks).held(&now);
    assert_eq!(held[0], now[0]);
    assert_ne!(held[1], now[1]);
    assert_eq!(held[1].id, "b");
    assert_eq!(held[2], now[2]);
}

#[test]
fn an_entry_the_reader_does_not_name_is_left_as_it_is() {
    let items = [item("a", "1"), item("b", "2")];
    let marks = vec![mark(&items[0]), "".into(), "é".into()];
    assert_eq!(kept(marks).held(&items), items);
    assert_eq!(kept(Vec::new()).held(&items), items);
}
