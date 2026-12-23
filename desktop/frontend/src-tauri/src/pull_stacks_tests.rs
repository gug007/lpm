use super::*;

fn link<'a>(number: u64, branch: &'a str, base: &'a str) -> Link<'a> {
    Link {
        number,
        branch,
        base,
        from_fork: false,
    }
}

/// "42: 2 of 2 on 38", by number.
fn read(pulls: &[Link]) -> Vec<String> {
    let mut places: Vec<_> = places(pulls).into_iter().collect();
    places.sort_by_key(|(number, _)| *number);
    places
        .into_iter()
        .map(
            |(
                number,
                StackPlace {
                    place,
                    of,
                    on,
                    base,
                },
            )| {
                let on = on.map_or(format!("into {base}"), |n| format!("on {n}"));
                format!("{number}: {place} of {of} {on}")
            },
        )
        .collect()
}

#[test]
fn one_built_on_anothers_branch_comes_after_it() {
    let pulls = [
        link(50, "c", "b"),
        link(42, "b", "a"),
        link(38, "a", "main"),
        link(33, "z", "main"),
    ];
    assert_eq!(
        read(&pulls),
        [
            "38: 1 of 3 into main",
            "42: 2 of 3 on 38",
            "50: 3 of 3 on 42"
        ]
    );
}

#[test]
fn two_on_the_same_one_each_count_their_own_way_up() {
    let pulls = [
        link(1, "a", "main"),
        link(2, "b", "a"),
        link(3, "c", "a"),
        link(4, "d", "c"),
    ];
    assert_eq!(
        read(&pulls),
        [
            "1: 1 of 3 into main",
            "2: 2 of 2 on 1",
            "3: 2 of 3 on 1",
            "4: 3 of 3 on 3"
        ]
    );
}

#[test]
fn a_forks_branch_is_nobodys_base_but_its_pull_request_can_be_built_on_one() {
    let fork = |number, branch, base| Link {
        from_fork: true,
        ..link(number, branch, base)
    };
    assert!(read(&[fork(7, "develop", "main"), link(8, "x", "develop")]).is_empty());
    assert_eq!(
        read(&[link(7, "a", "main"), fork(8, "a", "a")]),
        ["7: 1 of 2 into main", "8: 2 of 2 on 7"]
    );
}

#[test]
fn a_base_no_open_pull_request_has_is_no_stack() {
    assert!(read(&[link(7, "a", "release"), link(8, "b", "main")]).is_empty());
    assert!(read(&[link(7, "", ""), link(8, "", "")]).is_empty());
}

#[test]
fn of_two_on_one_branch_the_older_counts() {
    let pulls = [
        link(9, "a", "release"),
        link(5, "a", "main"),
        link(10, "b", "a"),
    ];
    assert_eq!(read(&pulls), ["5: 1 of 2 into main", "10: 2 of 2 on 5"]);
}

#[test]
fn a_circle_starts_at_its_oldest() {
    let pulls = [
        link(3, "c", "b"),
        link(2, "b", "a"),
        link(1, "a", "c"),
        link(4, "d", "b"),
    ];
    assert_eq!(
        read(&pulls),
        [
            "1: 1 of 3 into c",
            "2: 2 of 3 on 1",
            "3: 3 of 3 on 2",
            "4: 3 of 3 on 2"
        ]
    );
    assert_eq!(
        read(&[link(1, "a", "b"), link(2, "b", "a")]),
        ["1: 1 of 2 into b", "2: 2 of 2 on 1"]
    );
}
