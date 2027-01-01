use super::*;

fn searched(count: usize, at: &[i64]) -> Result<Searched, String> {
    let heads = at
        .iter()
        .map(|&at| Head {
            from: "Stripe".into(),
            subject: format!("Invoice {at}"),
            at,
        })
        .collect();
    Ok(Searched { count, heads })
}

#[test]
fn accounts_add_up_and_the_newest_three_lead() {
    let all = together(vec![
        ("Work".into(), searched(4, &[40, 30, 10])),
        ("Personal".into(), searched(2, &[50, 20])),
    ])
    .unwrap();
    assert_eq!(all.count, 6);
    let at: Vec<i64> = all.emails.iter().map(|e| e.at).collect();
    assert_eq!(at, [50, 40, 30]);
    assert!(all.unchecked.is_empty());
}

#[test]
fn an_account_that_cant_be_searched_is_named_while_another_answers() {
    let down = || Err("Can't reach Gmail: timed out".to_string());
    let some = together(vec![
        ("Work".into(), searched(1, &[10])),
        ("Support".into(), down()),
    ])
    .unwrap();
    assert_eq!((some.count, some.unchecked), (1, vec!["Support".into()]));
    assert_eq!(
        together(vec![("Support".into(), down())]),
        Err("Can't reach Gmail: timed out".into())
    );
}
