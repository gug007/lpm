// What an email says about itself, read from the start of it as it was sent:
// who it's from, its subject and date, and its text. Whoever sent it chose
// every word, so none of it can reach a terminal as a key press.
use crate::untrusted;
use mail_parser::MessageParser;

const MAX_TEXT_CHARS: usize = 12_000;

#[derive(Debug, Default, PartialEq)]
pub(crate) struct Message {
    pub(crate) id: String,
    pub(crate) from: String,
    pub(crate) subject: String,
    pub(crate) date: String,
    pub(crate) text: String,
}

pub(crate) fn read(raw: &[u8]) -> Message {
    let Some(m) = MessageParser::default().parse(raw) else {
        return Message::default();
    };
    let from = m
        .from()
        .and_then(|list| list.first())
        .map(|a| match (a.name().map(str::trim), a.address()) {
            (Some(name), Some(address)) if !name.is_empty() => format!("{name} <{address}>"),
            (_, Some(address)) => address.to_string(),
            (Some(name), None) => name.to_string(),
            (None, None) => String::new(),
        })
        .unwrap_or_default();
    Message {
        id: untrusted::one_line(m.message_id().unwrap_or_default()),
        from: untrusted::one_line(&from),
        subject: untrusted::one_line(m.subject().unwrap_or_default()),
        date: m.date().map(|d| d.to_rfc3339()).unwrap_or_default(),
        text: cut(&untrusted::plain(&m.body_text(0).unwrap_or_default())),
    }
}

fn cut(text: &str) -> String {
    match text.char_indices().nth(MAX_TEXT_CHARS) {
        Some((at, _)) => format!("{}\n[The rest of the email is cut.]", &text[..at]),
        None => text.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_multipart_email_gives_its_plain_text_decoded() {
        let raw = "Message-ID: <inv-1042@northwind.example>\r\nFrom: \"Northwind Billing\" <billing@northwind.example>\r\nSubject: =?UTF-8?Q?Invoice_#1042_=E2=80=94_due_Dec_20?=\r\nDate: Sun, 6 Dec 2026 12:07:00 +0000\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=b\r\n\r\n--b\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nHi, your December invoice is attached =E2=80=94 $240.00.\r\n--b\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Hi</p>\r\n--b--\r\n";
        assert_eq!(
            read(raw.as_bytes()),
            Message {
                id: "inv-1042@northwind.example".into(),
                from: "Northwind Billing <billing@northwind.example>".into(),
                subject: "Invoice #1042 — due Dec 20".into(),
                date: "2026-12-06T12:07:00Z".into(),
                text: "Hi, your December invoice is attached — $240.00.".into(),
            }
        );
    }

    #[test]
    fn an_html_email_reads_as_text_and_control_characters_go() {
        let raw = "From: a@b.example\r\nSubject: Hello\u{1b}[2J\r\nContent-Type: text/html\r\n\r\n<html><body><p>Run <b>this</b></p></body></html>\r\n";
        let message = read(raw.as_bytes());
        assert_eq!(message.from, "a@b.example");
        assert_eq!(message.subject, "Hello[2J");
        assert!(message.text.contains("Run this"), "{:?}", message.text);
    }

    #[test]
    fn a_long_email_is_cut() {
        let raw = format!("Subject: Long\r\n\r\n{}", "a".repeat(MAX_TEXT_CHARS + 5));
        let text = read(raw.as_bytes()).text;
        assert_eq!(
            text,
            format!(
                "{}\n[The rest of the email is cut.]",
                "a".repeat(MAX_TEXT_CHARS)
            )
        );
    }
}
