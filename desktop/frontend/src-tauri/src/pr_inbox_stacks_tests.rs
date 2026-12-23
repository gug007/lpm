use super::*;
use serde_json::json;

#[test]
fn a_stack_reads_from_the_one_to_merge_first() {
    let waiting = |numbers: &[u64]| {
        let listed: Vec<_> = numbers.iter().map(|n| json!({ "number": n })).collect();
        crate::pr_inbox::parse_list(&json!(listed).to_string()).unwrap()
    };
    let link = |number: u64, head: &str, base: &str| json!({ "number": number, "headRefName": head, "baseRefName": base, "isCrossRepository": false });
    let open = json!([
        link(9, "e", "main"),
        link(8, "d", "b"),
        link(7, "c", "b"),
        link(6, "b", "a"),
        link(5, "a", "main"),
    ])
    .to_string();
    let read = |numbers: &[u64]| -> Vec<(u64, Option<(usize, usize, Option<u64>)>)> {
        stacked(waiting(numbers), &open)
            .into_iter()
            .map(|pr| (pr.number, pr.stack.map(|s| (s.place, s.of, s.on))))
            .collect()
    };
    let on = |place, of, on| Some((place, of, Some(on)));
    assert_eq!(
        read(&[9, 7, 5, 8, 6]),
        [
            (9, None),
            (5, Some((1, 3, None))),
            (6, on(2, 3, 5)),
            (7, on(3, 3, 6)),
            (8, on(3, 3, 6)),
        ]
    );
    // #6 isn't waiting on you, but the ones on it still follow #5.
    assert_eq!(
        read(&[8, 9, 5]),
        [(5, Some((1, 3, None))), (8, on(3, 3, 6)), (9, None)]
    );
    assert_eq!(stacked(waiting(&[9, 5]), "not json"), waiting(&[9, 5]));
}
