// Why Telegram didn't take an automation's result, in plain words with the way
// out. What Telegram said itself is kept beside it, for whoever needs it.
use crate::telegram::{ApiError, UNREACHABLE};

fn place(kind: &str) -> &'static str {
    match kind {
        "group" | "supergroup" => "group",
        "channel" => "channel",
        _ => "chat",
    }
}

/// `kind` is Telegram's word for the chat: "private", "group", "supergroup" or
/// "channel". A refusal nobody knows the way out of keeps Telegram's own words.
pub(crate) fn reason(e: &ApiError, kind: &str) -> String {
    let here = place(kind);
    let said = e.text.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| said.contains(w));
    match e.code {
        None if e.text.starts_with(UNREACHABLE) => {
            "lpm couldn't reach Telegram. Check your internet connection.".into()
        }
        Some(401) => {
            "Telegram no longer accepts your bot's token. Connect the bot again in Settings › Notifications."
                .into()
        }
        Some(429) => match e.retry_after {
            Some(secs) => format!(
                "Telegram got too many messages at once and asks for a break of {secs} seconds. Later results go out as usual."
            ),
            None => "Telegram got too many messages at once. Later results go out as usual.".into(),
        },
        Some(500..=599) => {
            "Telegram is having trouble of its own. Later results go out as usual.".into()
        }
        _ if has(&["was kicked", "is not a member"]) => {
            format!("Your bot was removed from this {here}. Add it back, or send to another chat.")
        }
        _ if has(&["blocked by the user"]) => {
            "You blocked your bot in Telegram. Unblock it there, or send to another chat.".into()
        }
        _ if has(&["user is deactivated"]) => {
            "This chat's Telegram account is gone. Send to another chat.".into()
        }
        _ if has(&["can't initiate conversation"]) => {
            "Your bot can't write first. Open it in Telegram and press Start.".into()
        }
        _ if has(&["upgraded to a supergroup"]) => {
            "This group moved to a new chat in Telegram. Add it to lpm again, then send to it.".into()
        }
        _ if has(&["chat not found", "group chat was deleted", "chat was deleted"]) => {
            format!("Telegram can't find this {here} any more. Send to another chat.")
        }
        _ if has(&[
            "not enough rights",
            "no rights to send",
            "need administrator rights",
            "chat_write_forbidden",
        ]) =>
        {
            format!("Your bot isn't allowed to write in this {here}. Allow it in Telegram, or send to another chat.")
        }
        _ if has(&["message is too long", "message_too_long"]) => {
            "The result is too long for Telegram. Ask the automation for a shorter one.".into()
        }
        _ => e.text.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn refused(code: i64, said: &str) -> ApiError {
        ApiError {
            code: Some(code),
            retry_after: None,
            text: format!("Telegram said: {said}"),
        }
    }

    #[test]
    fn each_cause_has_its_own_way_out() {
        let supergroup = |code, said| reason(&refused(code, said), "supergroup");
        assert_eq!(
            supergroup(403, "Forbidden: bot was kicked from the supergroup chat"),
            "Your bot was removed from this group. Add it back, or send to another chat."
        );
        assert_eq!(
            reason(
                &refused(403, "Forbidden: bot is not a member of the channel chat"),
                "channel"
            ),
            "Your bot was removed from this channel. Add it back, or send to another chat."
        );
        assert_eq!(
            reason(
                &refused(403, "Forbidden: bot was blocked by the user"),
                "private"
            ),
            "You blocked your bot in Telegram. Unblock it there, or send to another chat."
        );
        assert!(supergroup(
            400,
            "Bad Request: group chat was upgraded to a supergroup chat"
        )
        .starts_with("This group moved to a new chat"));
        assert!(supergroup(400, "Bad Request: chat not found")
            .starts_with("Telegram can't find this group"));
        assert!(supergroup(401, "Unauthorized").contains("Connect the bot again"));
        assert!(supergroup(400, "Bad Request: message is too long").contains("too long"));
        assert!(supergroup(
            400,
            "Bad Request: not enough rights to send text messages to the chat"
        )
        .contains("isn't allowed to write"));
        assert!(supergroup(502, "Bad Gateway").contains("trouble of its own"));
    }

    #[test]
    fn no_network_is_not_telegram_saying_no() {
        let e = ApiError {
            code: None,
            retry_after: None,
            text: format!("{UNREACHABLE}: error sending request"),
        };
        assert_eq!(
            reason(&e, "private"),
            "lpm couldn't reach Telegram. Check your internet connection."
        );
    }

    #[test]
    fn an_unknown_refusal_keeps_telegrams_words() {
        assert_eq!(
            reason(&refused(400, "Bad Request: something new"), "group"),
            "Telegram said: Bad Request: something new"
        );
    }

    #[test]
    fn a_pause_telegram_asks_for_is_told() {
        let e = ApiError {
            code: Some(429),
            retry_after: Some(35),
            text: "Telegram said: Too Many Requests: retry after 35".into(),
        };
        assert!(reason(&e, "group").contains("a break of 35 seconds"));
    }
}
