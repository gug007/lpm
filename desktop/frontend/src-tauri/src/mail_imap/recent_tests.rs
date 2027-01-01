use super::super::tests::{imap, sent};
use super::*;

fn day() -> NaiveDate {
    NaiveDate::from_ymd_opt(2026, 12, 2).unwrap()
}

#[test]
fn a_search_looks_at_the_mail_since_a_day() {
    let mut found = imap("* SEARCH 41 7 12\r\na1 OK SEARCH completed (Success)\r\n");
    let uids = found.since(day(), "from:stripe.com \"past due\"").unwrap();
    assert_eq!(uids, [7, 12, 41]);
    assert_eq!(
        sent(&found),
        "a1 UID SEARCH SINCE 2-Dec-2026 X-GM-RAW \"from:stripe.com \\\"past due\\\"\"\r\n"
    );
}

#[test]
fn no_words_find_all_of_it() {
    let mut all = imap("* SEARCH\r\na1 OK SEARCH completed (Success)\r\n");
    assert!(all.since(day(), "").unwrap().is_empty());
    assert_eq!(sent(&all), "a1 UID SEARCH SINCE 2-Dec-2026\r\n");
}

#[test]
fn messages_come_newest_first_and_stay_unread() {
    let one =
        "From: Stripe <billing@stripe.example>\r\nSubject: Invoice INV-2031 is past due\r\n\r\n";
    let two = "Subject: =?UTF-8?Q?Caf=C3=A9?=\r\nFrom: owner@cafe.example\r\n\r\n";
    let script = format!(
        "* 3 FETCH (UID 7 INTERNALDATE \" 9-Dec-2026 08:12:00 +0000\" BODY[HEADER.FIELDS (FROM SUBJECT)] {{{}}}\r\n{one})\r\n\
         * 5 FETCH (UID 12 INTERNALDATE \"22-Dec-2026 01:00:00 +0200\" BODY[HEADER.FIELDS (FROM SUBJECT)] {{{}}}\r\n{two})\r\n\
         a1 OK Success\r\n",
        one.len(),
        two.len()
    );
    let mut imap = imap(&script);
    let heads = imap.heads(&[7, 12]).unwrap();
    let named: Vec<(&str, &str)> = heads
        .iter()
        .map(|h| (h.from.as_str(), h.subject.as_str()))
        .collect();
    assert_eq!(
        named,
        [
            ("owner@cafe.example", "Café"),
            ("Stripe", "Invoice INV-2031 is past due")
        ]
    );
    assert_eq!(heads[1].at, 1_796_803_920_000);
    assert!(sent(&imap).contains("BODY.PEEK["), "{}", sent(&imap));
}
